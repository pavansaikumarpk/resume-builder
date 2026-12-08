const {validateResumeObject}=require('./resumeSafety');
const {inventory,exactRows,numericSafe}=require('./draftCompat');
const prompts=require('./recommendationPrompts.json');
const schemas=require('./recommendationSchemas.json');
const {expandDraftRows,groupProposals,rankVerifiedOptions}=require('./reviewEfficiency');
const {usableImpactIdea}=require('./impactIdeas');
const {jobText,additionTargets,collectRequirements,collectAdditions,diagnostics,lexicalRequirements,lexicalAdditions,emptyEntrySuggestions}=require('./jdExpansion');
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
// One request per phase for normal resumes; larger ones use bounded batches.
// Do not burst the same Groq model with repeated full-resume prompts.
async function limited(batches,fn){
 const output=[];
 for(const batch of batches)output.push(await fn(batch));
 return output;
}
async function validated(call,system,payload,tokens,key,ids,check){
 for(let i=0;i<2;i++){
  try{
   const raw=await call(system,{...payload,repair:i?'Return each expected ID exactly once and use the required schema.':undefined},tokens,{jsonSchema:schemas[key],schemaName:'recommendation_'+key,preferBackup:key==='verdicts',reasoningEffort:'low'});
   const rows=key==='decisions'?expandDraftRows(raw,ids):exactRows(raw?.[key],ids);
   if(check&&!Array.from(rows.values()).every(check))throw Error('Invalid review row');
   return rows;
  }catch(e){
   // Do not consume more quota retrying an exhausted account or cancelled request.
   if(e.response||e.status||['ERR_CANCELED','ECONNABORTED','ETIMEDOUT'].includes(e.code))throw e;
   if(i){e.reviewPhase=key;e.status=502;throw e;}
  }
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
async function createRecommendations(data,jd,call,{expand=true}={}){
 if(!validateResumeObject(data)||typeof jd!=='string'||jd.trim().length<20||jd.length>30000||JSON.stringify(data).length>180000)throw Object.assign(Error('Invalid resume or job description'),{status:400});
 const {points,groups,facts}=inventory(data);
 if(!points.length||points.length>96||!points.some(p=>p.source)&&!facts.length)throw Object.assign(Error('Add resume content or shorten your resume'),{status:400});
 const targets=expand?additionTargets(data,points):[];
 const relevantJD=jobText(jd);
 const extras=extraCandidates(data,points,groups),all=[...points,...extras];
 const context=points.filter(p=>p.source).map(compact);
 const evidence=[...context.map(p=>p.source),...facts,...extras.map(p=>p.source)].join('\n');
 if(JSON.stringify({context,facts,extras}).length>45000)throw Object.assign(Error('Resume evidence exceeds review limit'),{status:400});
 const batchSize=all.length<=36&&JSON.stringify(all.map(compact)).length<=13000?36:18;
 const batches=await limited(chunks(all,batchSize),batch=>{
  const ids=new Set(batch.map(p=>p.id));
  const otherEvidence=context.filter(p=>!ids.has(p.id));
  const first=batch[0]===all[0];
  return validated(call,prompts.draft,{jobDescription:relevantJD,candidateEvidence:otherEvidence,facts,points:batch.map(compact),additionTargets:first?targets:[],includeRequirements:expand&&first},Math.min(5600,1300+batch.reduce((sum,p)=>sum+(p.kind==='skill'?35:135),0)+(first&&targets.length?1400:0)),'decisions',batch.map(p=>p.id),r=>['keep','modify','remove','add'].includes(r.action)&&txt(r.reason)&&Array.isArray(r.options));
 });
 const rows=new Map(batches.flatMap(m=>[...m]));
 const ideas=new Map(batches.flatMap(m=>[...(m.impactIdeas||[])]));
 const expansionProvided=expand&&batches.some(m=>m.expansionProvided);
 const requirements=collectRequirements(batches.flatMap(m=>m.requirements||[]),relevantJD,points);
 if(expansionProvided&&!requirements.length)requirements.push(...lexicalRequirements(relevantJD,points));
 let additions=collectAdditions(batches.flatMap(m=>m.additions||[]),targets,points,relevantJD);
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
 const verdictBatches=await limited(groupProposals(proposals,32),batch=>{
  const ids=new Set(batch.map(p=>p.id));
  const sources=new Set(batch.map(p=>p.sourceId));
  const checks=batch.map(({id,sourceId,kind,source,sectionTitle,itemTitle,role,category,action,text,jdQuote})=>({id,sourceId,kind,source,sectionTitle,itemTitle,role,category,action,text,jdQuote}));
  return validated(call,prompts.verify,{jobDescription:relevantJD,candidateEvidence:context.filter(p=>!sources.has(p.id)),facts,otherProposedChanges:plan.filter(p=>!ids.has(p.id)),proposals:checks},Math.min(2800,700+batch.length*65),'verdicts',batch.map(p=>p.id),r=>typeof r.approved==='boolean'&&txt(r.reason)&&(!r.approved||['high','medium','low'].includes(r.impact)));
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
 // A second, bounded gap-only pass when the first model reports missing
 // requirements but yields no actionable additions. No fabricated match score.
 let gapReviewIncomplete=false;
 if(expand&&targets.length&&!additions.length&&requirements.some(r=>r.status==='not_shown'&&!/enrolled|university student|apprenticeship program/i.test(r.quote))){
  try{
   const raw=await call(prompts.gaps,{jobDescription:relevantJD,candidateEvidence:context,facts,additionTargets:targets,requirements:requirements.filter(r=>r.status==='not_shown')},2000,{jsonSchema:schemas.gaps,schemaName:'recommendation_gaps',preferBackup:true,reasoningEffort:'low'});
   additions=collectAdditions(raw?.additions,targets,points,relevantJD);
  }catch{gapReviewIncomplete=true;}
 }
 if(expansionProvided&&!additions.length)additions=lexicalAdditions(relevantJD,points,targets);
 const qualityAdditions=expansionProvided?emptyEntrySuggestions(targets,[...items,...additions]):[];
 const finalItems=[...items,...additions,...qualityAdditions];
 const notices=expand?diagnostics(data,relevantJD,targets,points):[];
 if(expand&&!requirements.length)notices.push({kind:'job',message:'No specific job requirements were identified. Check the full posting; the review can still improve general resume quality.'});
 if(gapReviewIncomplete)notices.push({kind:'job',message:'The extra AI gap pass could not finish. Available suggestions and recognized missing keywords are shown; run a new review if needed.'});
 return {success:true,reviewVersion:3,engine:'javascript',reviewedPointCount:points.length,items:finalItems,changedPointCount:finalItems.filter(p=>p.action!=='keep').length,jobReview:{requirements,notices,additionCount:additions.length,qualityAdditionCount:qualityAdditions.length,proposedCount:proposals.length,verifiedCount:items.filter(p=>p.qualityStatus==='verified').length,gapReviewIncomplete}};

}
module.exports={createRecommendations};
