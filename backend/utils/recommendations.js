const {createHash}=require('node:crypto');
const {validateResumeObject}=require('./resumeSafety');
const {inventory,exactRows,numericSafe}=require('./draftCompat');
const prompts=require('./recommendationPrompts.json');
const schemas=require('./recommendationSchemas.json');
const {expandDraftRows,groupProposals,rankVerifiedOptions}=require('./reviewEfficiency');
const {usableImpactIdea}=require('./impactIdeas');
const {buildSkillGaps}=require('./skillGaps');
const {isStructuredProviderFailure}=require('./providerErrors');
const {analyzeJobContext}=require('./jobContext');
const arr=v=>Array.isArray(v)?v:[];
const txt=v=>typeof v==='string'?v.trim():'';
const norm=v=>txt(v).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu,' ').trim();
const phrase=v=>txt(v).normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const skillKey=v=>{const k=phrase(v).replace(/[\s._-]+/g,'');return ({js:'javascript',ts:'typescript',reactjs:'react',postgres:'postgresql',restapis:'restapi',restfulapis:'restapi',restfulapi:'restapi',node:'nodejs'})[k]||k;};
const dup=(a,b)=>{
 if(!norm(a)||!norm(b))return false;
 if(norm(a)===norm(b))return true;
 if(!numericSafe(a,b,true))return false;
 const x=new Set(norm(a).split(' ')),y=new Set(norm(b).split(' '));
 return Math.min(x.size,y.size)>=6&&[...x].filter(v=>y.has(v)).length/new Set([...x,...y]).size>=0.84;
};
const compact=({id,kind,source,sectionTitle,itemTitle,role,category})=>({id,kind,source,sectionTitle,itemTitle,role,category});
const chunks=(values,size)=>Array.from({length:Math.ceil(values.length/size)},(_,i)=>values.slice(i*size,(i+1)*size));
// Retry only the failing batch. Rebuild its evidence and proposal context
// from the full inventory, never treating absent rows as implicit keeps.
async function reviewBatches(batches,review){
 const results=[];
 for(const batch of batches){
  try{
   results.push(await review(batch,false));
  }catch(error){
   if(!error.reviewPhase)throw error;
   let size=batch.length>8?Math.ceil(batch.length/2):batch.length;
   if(error.reviewPhase==='verdicts'&&size<batch.length&&batch[size].sourceId===batch[size-1].sourceId)size++;
   const parts=chunks(batch,size);
   for(const part of parts)results.push(await review(part,true));
  }
 }
 return results;
}
async function validated(call,system,payload,tokens,key,ids,check,repair,progress){
 try{
  const instruction=key==='decisions'
   ?'Partition expectedIds exactly once between keptIds and decisions. Never return IDs from other evidence.'
   :'Return one verdict per expectedId using the full proposal ID including its suffix.';
  // Include proposal text as well as IDs so a re-draft can never reuse a stale verdict.
  const slot=key+':'+createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  const raw=progress[slot]??await call(system,{...payload,expectedIds:ids,repair:repair?instruction:undefined},tokens,{
   jsonSchema:schemas[key],schemaName:'recommendation_'+key,
   preferBackup:repair?key==='decisions':key==='verdicts',
   reasoningEffort:!repair&&key==='decisions'&&payload.jobContext&&ids.length<=36?'medium':'low'
  });
  const rows=key==='decisions'?expandDraftRows(raw,ids):exactRows(raw?.[key],ids);
  if(check&&!Array.from(rows.values()).every(check))throw Error('Invalid review row');
  progress[slot]=raw;
  return rows;
 }catch(e){
  if(!isStructuredProviderFailure(e)&&(e.response||e.status||['ERR_CANCELED','ECONNABORTED','ETIMEDOUT'].includes(e.code)))throw e;
  e.reviewPhase=key;
  e.status=502;
  throw e;
 }
}
function extraCandidates(data,points,groups){
 const result=[], originals=points.filter(p=>p.kind==='bullet').map(p=>p.source);
 for(const g of groups){
  const item=arr(data[g.sectionKey])[g.itemIndex];
  if(!item||typeof item!=='object'||arr(data.sections).some(s=>s?.key===g.sectionKey&&s.type==='bullets'))continue;
  for(const k of ['additionalEvidence','achievements','responsibilities']){
   for(const v of arr(item[k])){
    const source=typeof v==='string'?txt(v):['text','description','content','name'].map(k=>txt(v?.[k])).find(Boolean)||'';
    if(source.split(/\s+/).length<4||originals.some(x=>dup(x,source))||result.some(x=>dup(x.source,source)))continue;
    result.push({id:'A'+(result.length+1),kind:'bulletAdd',source,sectionKey:g.sectionKey,sectionTitle:g.sectionTitle,itemIndex:g.itemIndex,itemTitle:g.itemTitle});
    if(result.length>=5)return result;
   }
  }
 }
 return result;
}
async function createRecommendations(data,jd,call,{includeSkillGaps=false,includeJobContext=false,progress={}}={}){
 if(!validateResumeObject(data)||typeof jd!=='string'||jd.trim().length<20||jd.length>30000||JSON.stringify(data).length>180000)throw Object.assign(Error('Invalid resume or job description'),{status:400});
 const {points,groups,facts}=inventory(data);
 if(points.length>96)throw Object.assign(Error('Too many review points'),{status:400,code:'REVIEW_POINT_LIMIT'});
 if(!points.length||!points.some(p=>p.source)&&!facts.length)throw Object.assign(Error('Add resume content'),{status:400,code:'REVIEW_EMPTY'});
 const extras=extraCandidates(data,points,groups),all=[...points,...extras];
 const context=points.filter(p=>p.source).map(compact);
 const evidence=[...context.map(p=>p.source),...facts,...extras.map(p=>p.source)].join('\n');
 if(JSON.stringify({context,facts,extras}).length>45000)throw Object.assign(Error('Resume evidence exceeds review limit'),{status:400,code:'REVIEW_EVIDENCE_LIMIT'});
 if(includeJobContext&&!Object.hasOwn(progress,'jobContext')){
  progress.jobContext=await analyzeJobContext(jd,context,call);
 }
 const jobContext=progress.jobContext||null;
 // Keep evidence and skills together for normal resumes, including imported
 // creative resumes with many skills. Large inputs remain bounded.
 const compactSize=JSON.stringify(all.map(compact)).length;
 // A short list of unchanged skill IDs costs far less than a second
 // copy of the full evidence, job posting and drafting instructions.
 const skillHeavy=includeJobContext&&all.length<=48&&compactSize<=10000&&all.filter(p=>p.kind!=='skill').length<=14;
 const batchSize=skillHeavy?48:compactSize<=13000?36:18;
 const batches=await reviewBatches(chunks(all,batchSize),(batch,repair)=>{
  const ids=new Set(batch.map(p=>p.id));
  const otherEvidence=context.filter(p=>!ids.has(p.id));
  const firstBatch=batch[0]?.id===all[0]?.id;
  const extractSkills=includeSkillGaps&&firstBatch;
  return validated(call,prompts.draft,{jobDescription:jd,jobContext:jobContext||undefined,candidateEvidence:otherEvidence,facts,points:batch.map(compact),extractSkills},Math.min(skillHeavy?3800:extractSkills?6500:4200,1300+batch.reduce((sum,p)=>sum+(p.kind==='skill'?35:135),0)+(extractSkills?2200:0)),'decisions',batch.map(p=>p.id),r=>['keep','modify','remove','add'].includes(r.action)&&txt(r.reason)&&Array.isArray(r.options),repair,progress);
 });
 const rows=new Map(batches.flatMap(m=>[...m]));
 const ideas=new Map(batches.flatMap(m=>[...(m.impactIdeas||[])]));
 const decisions=new Map(),proposals=[];
 const keep=(p,reason)=>({...p,original:p.kind==='bulletAdd'?'':p.source,action:'keep',options:[],reason:txt(reason).slice(0,260),priority:'none'});
 for(const p of all){
  const r=rows.get(p.id),reason=txt(r.reason),quote=txt(r.jdQuote);
  decisions.set(p.id,keep(p,r.action==='keep'?reason:'Original retained: no proposed change passed all quality checks.'));
  if(r.action==='keep')continue;
  const valid=p.kind==='bulletAdd'?r.action==='add':r.action==='modify'&&!!p.source||r.action==='remove'&&!!p.source||r.action==='add'&&p.kind==='text'&&!p.source;
  if(!valid)continue;
  const jdQuote=quote&&quote.length<=240&&phrase(jd).includes(phrase(quote))?quote:'';
  const values=r.action==='remove'?['']:arr(r.options).map(txt).filter(Boolean);
  const accepted=[];
  for(const value of values){
   if(r.action!=='remove'){
    if(value.length>(p.kind==='text'?2000:p.kind==='skill'?100:650)||(p.kind!=='bulletAdd'&&(norm(value)===norm(p.source)&&p.kind!=='skill'||value===p.source))||accepted.some(x=>dup(x,value)))continue;
    if(p.kind==='skill'&&skillKey(value)!==skillKey(p.source))continue;
    if(!numericSafe(p.kind==='text'?evidence:p.source,value,p.kind==='bullet'||p.kind==='bulletAdd'))continue;
   }
   accepted.push(value);
   proposals.push({...compact(p),id:p.id+':'+(accepted.length-1),sourceId:p.id,action:r.action,text:value,reason,jdQuote});
   if(accepted.length===2)break;
  }
 }
 const plan=proposals.map(({id,sourceId,action,text})=>({id,sourceId,action,text}));
 if(JSON.stringify(plan).length>70000)throw Error('Too many proposed changes');
 const verdictBatches=await reviewBatches(groupProposals(proposals,32),(batch,repair)=>{
  const ids=new Set(batch.map(p=>p.id));
  const sources=new Set(batch.map(p=>p.sourceId));
  const checks=batch.map(({id,sourceId,kind,source,sectionTitle,itemTitle,role,category,action,text,jdQuote})=>({id,sourceId,kind,source,sectionTitle,itemTitle,role,category,action,text,jdQuote}));
  return validated(call,prompts.verify,{jobDescription:jd,jobContext:jobContext||undefined,candidateEvidence:context.filter(p=>!sources.has(p.id)),facts,otherProposedChanges:plan.filter(p=>!ids.has(p.id)),proposals:checks},Math.min(2800,700+batch.length*65),'verdicts',batch.map(p=>p.id),r=>typeof r.approved==='boolean'&&txt(r.reason)&&(!r.approved||['high','medium','low'].includes(r.impact)),repair,progress);
 });
 const verdicts=new Map(verdictBatches.flatMap(m=>[...m]));
 const originals=points.filter(p=>p.kind==='bullet');
 const globalAccepted=[];
 for(const p of all){
  const options=[];let selected=null;
  for(const v of rankVerifiedOptions(proposals.filter(x=>x.sourceId===p.id),verdicts)){
   const verdict=verdicts.get(v.id);
   if(!verdict?.approved||verdict.impact==='low')continue;
   if(v.action!=='remove'&&['bullet','bulletAdd'].includes(p.kind)&&(originals.some(o=>o.id!==p.id&&dup(o.source,v.text))||globalAccepted.some(o=>o.id!==p.id&&dup(o.text,v.text))))continue;
   if(p.kind==='skill'&&v.action==='modify'&&points.some(o=>o.kind==='skill'&&o.id!==p.id&&skillKey(o.source)===skillKey(v.text)))continue;
   if(!selected)selected={v,verdict};
   if(v.action!=='remove'){
    options.push({text:v.text,reason:txt(verdict.reason).slice(0,260)});
    if(['bullet','bulletAdd'].includes(p.kind))globalAccepted.push({id:p.id,text:v.text});
   }
  }
  if(selected){const {v,verdict}=selected;decisions.set(p.id,{...p,original:p.kind==='bulletAdd'?'':p.source,action:v.action,options,reason:v.reason.slice(0,260),jdQuote:v.jdQuote,priority:verdict.impact,qualityStatus:'verified'});}
 }
 // Optional creative alternatives are never passed off as verified facts.
 // They must be completed and explicitly confirmed by the candidate.
 for(const p of all){
  const idea=ideas.get(p.id),current=decisions.get(p.id);
  if(!usableImpactIdea(p,idea)||!['keep','modify'].includes(current.action))continue;
  if(current.action==='modify'){
   current.options=[...current.options.slice(0,1),idea];
  }else{
   decisions.set(p.id,{...current,action:'modify',options:[idea],reason:'Potential opportunity to make the achievement more specific, if supported by your experience.',priority:'medium',qualityStatus:'needs_confirmation'});
  }
 }
 // Preserve at least one source point per entry; removals remain user-controlled.
 const flatSections=new Map();
 for(const g of groups){
  if(arr(data.sections).some(s=>s?.key===g.sectionKey&&s.type==='bullets')){flatSections.set(g.sectionKey,[...(flatSections.get(g.sectionKey)||[]),...g.points]);continue;}
  if(g.points.length&&g.points.every(p=>decisions.get(p.id).action==='remove')){
   const p=g.points[0];decisions.set(p.id,keep(p,'Retain at least one original achievement.'));
  }
 }
 for(const ps of flatSections.values())if(ps.length&&ps.every(p=>decisions.get(p.id).action==='remove'))decisions.set(ps[0].id,keep(ps[0],'Retain at least one original activity.'));
 const items=all.map(p=>decisions.get(p.id)).filter(p=>p.kind!=='bulletAdd'||p.action==='add');
 const skillSuggestions=includeSkillGaps?buildSkillGaps(data,jd,batches.flatMap(m=>m.skillRequirements||[]),points,facts):[];
 items.push(...skillSuggestions);
 return {success:true,reviewVersion:3,engine:'javascript',reviewedPointCount:points.length,items,skillSuggestionCount:skillSuggestions.length,...(includeJobContext?{jobContext,jobContextStatus:jobContext?'analyzed':'unavailable'}:{}),changedPointCount:items.filter(p=>p.action!=='keep').length};
}
module.exports={createRecommendations};

