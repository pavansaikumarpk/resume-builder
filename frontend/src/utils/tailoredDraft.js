// Build a complete draft from validated source-addressed decisions, not arbitrary
// model-generated resume JSON. Nothing is persisted until the whole plan succeeds.
import {applyReviewSelection} from './reviewSession.js';

const array=v=>Array.isArray(v)?v:[];
const text=v=>typeof v==='string'?v.trim():'';
const allowed=new Set(['keep','modify','remove','add']);
const visible=(data,key)=>!Array.isArray(data.sections)||!data.sections.length||data.sections.some(s=>s.key===key);
const clone=v=>JSON.parse(JSON.stringify(v));
const read=v=>typeof v==='string'?text(v):['text','description','content','name'].map(k=>text(v?.[k])).find(Boolean)||'';
const useful=v=>Boolean(v.replace(/^\s*[•*-]\s*/,'').trim());
const reserved=new Set(['summary','experience','projects','skills','education','certifications','personalInfo','personalDetails','sections','importedText','importSource','__proto__','constructor','prototype']);
const field=item=>['description','bulletPoints','text'].find(k=>item?.[k]!=null);
const lines=v=>Array.isArray(v)?v:typeof v==='string'?v.split(/\r?\n/):[];
const address=op=>JSON.stringify(op.kind==='text'?['text',op.sectionKey]:op.kind==='skill'?['skill',op.categoryIndex,op.skillIndex]:['bullet',op.sectionKey,op.itemIndex,op.bulletIndex]);
function sourceInventory(data){
  const expected=new Map(), groups=new Map();
  const put=(op,source)=>expected.set(address(op),source);
  const lists=['experience','projects'].filter(k=>visible(data,k)).map(k=>[k,'list']);
  const seen=new Set(reserved);
  if(visible(data,'summary'))put({kind:'text',sectionKey:'summary'},text(data.summary));
  for(const s of array(data.sections)){
    const k=text(s?.key);
    if(!s?.isCustom||!k||seen.has(k)||k.startsWith('

export function buildTailoredDraft(original,review,makeId){
  if(!original||!review?.success||review.reviewVersion!==2||!review.quality)throw Error('The verified Python tailoring engine is required.');
  const groups=review.bulletActions, sections=review.sectionReviews, skills=review.skillActions, adds=review.skillAdditions;
  if(![groups,sections,skills,adds].every(Array.isArray))throw Error('Incomplete tailoring response.');
  const operations=[], seen=new Set(), allIds=new Set();
  const {expected,groups:sourceGroups}=sourceInventory(original);
  const originalBulletSources=new Set([...expected].filter(([key])=>JSON.parse(key)[0]==='bullet').map(([,v])=>v));
  let count=0;
  const push=(d,op)=>{
    if(!d||!allowed.has(d.action)||!d.reviewId||allIds.has(d.reviewId))throw Error('Missing or duplicate source decision.');
    const key=address(op);
    if(!expected.has(key)||expected.get(key)!==text(d.original))throw Error('Could not safely assemble the tailored resume: source decision does not match the original.');
    expected.delete(key);
    allIds.add(d.reviewId);count++;
    if(d.action==='keep')return;
    if(d.qualityStatus!=='verified')throw Error('An unverified recommendation cannot be automatically applied.');
    operations.push({...op,id:d.reviewId,action:d.action,original:d.original,value:d.text});
  };
  for(const s of sections){
    if(!visible(original,s.sectionKey)||seen.has('text:'+s.sectionKey))throw Error('Invalid text-section decision.');
    seen.add('text:'+s.sectionKey);
    push(s,{kind:'text',sectionKey:s.sectionKey});
  }
  for(const g of groups){
    if(!visible(original,g.sectionKey)||!Number.isInteger(g.itemIndex)||!Array.isArray(g.bullets)||!Array.isArray(g.additions))throw Error('Invalid resume entry.');
    const prefix=g.sectionKey+':'+g.itemIndex;
    if(seen.has(prefix))throw Error('Duplicate resume entry.');
    seen.add(prefix);
    const indexes=new Set();
    for(const b of g.bullets){
      if(!Number.isInteger(b.bulletIndex)||indexes.has(b.bulletIndex)||!['keep','modify','remove'].includes(b.action))throw Error('Invalid bullet decision.');
      indexes.add(b.bulletIndex);
      push(b,{kind:'bullet',sectionKey:g.sectionKey,itemIndex:g.itemIndex,bulletIndex:b.bulletIndex});
    }
    for(const [i,a] of g.additions.entries()){
      if(!text(a.text)||!text(a.source)||!text(a.verificationReason)||!sourceGroups.get(JSON.stringify([g.sectionKey,g.itemIndex]))?.includes(text(a.source)))throw Error('Unverified new point.');
      operations.push({id:'addition:'+prefix+':'+i,kind:'bulletAdd',action:'add',sectionKey:g.sectionKey,itemIndex:g.itemIndex,value:a.text});
    }
  }
  for(const s of skills){
    const key='skill:'+s.categoryIndex+':'+s.skillIndex;
    if(!visible(original,'skills')||seen.has(key)||!Number.isInteger(s.categoryIndex)||!Number.isInteger(s.skillIndex)||!['keep','modify','remove'].includes(s.action))throw Error('Invalid skill decision.');
    seen.add(key);
    push(s,{kind:'skill',categoryIndex:s.categoryIndex,skillIndex:s.skillIndex});
  }
  for(const [i,s] of adds.entries()){
    if(!visible(original,'skills')||!text(s.name)||!text(s.evidence)||!text(s.verificationReason)||!originalBulletSources.has(text(s.evidence)))throw Error('Unverified new skill.');
    operations.push({id:'skill-add:'+i,kind:'skillAdd',action:'add',category:s.category,value:s.name});
  }
  if(expected.size||count!==review.reviewedPointCount||count!==review.quality.sourcePointCount||sections.length!==review.reviewedTextSectionCount||skills.length!==review.reviewedSkillCount||groups.reduce((n,g)=>n+g.bullets.length,0)!==review.reviewedBulletCount||operations.length!==review.changedBulletCount||operations.length!==review.quality.verifiedChanges)throw Error('Tailoring coverage or change count does not match.');
  // All mutations happen on a copy, with removals before rewrites and additions.
  // Stable source indexes survive removals. Any conflict rejects the whole copy.
  const order={remove:0,modify:1,add:2};
  let data=clone(original),session={base:clone(original),version:2,history:[],dismissed:[]};
  for(const op of operations.sort((a,b)=>order[a.action]-order[b.action])){
    const result=applyReviewSelection(data,session,{...op,newId:makeId(),newCategoryId:makeId()});
    if(!result.ok)throw Error('Could not safely assemble the tailored resume: '+result.message);
    data=result.data;session=result.session;
  }
  return {resumeData:data,appliedCount:operations.length};
}
)||k.includes('.'))continue;
    seen.add(k);
    if(s.type==='text')put({kind:'text',sectionKey:k},text(data[k]));
    else if(['list','bullets'].includes(s.type))lists.push([k,s.type]);
  }
  for(const [sectionKey,type] of lists){
    array(data[sectionKey]).forEach((item,itemIndex)=>{
      const points=type==='bullets'||typeof item==='string'?[item]:lines(item?.[field(item)]);
      points.forEach((value,bulletIndex)=>{const source=read(value);if(useful(source))put({kind:'bullet',sectionKey,itemIndex,bulletIndex},source);});
      if(type!=='bullets'&&item&&typeof item==='object'){
        const extras=['additionalEvidence','achievements','responsibilities'].flatMap(k=>array(item[k]).map(read)).filter(useful);
        groups.set(JSON.stringify([sectionKey,itemIndex]),extras);
      }
    });
  }
  if(visible(data,'skills'))array(data.skills).forEach((category,categoryIndex)=>{
    const items=typeof category==='string'?[category]:array(category?.items);
    items.forEach((v,skillIndex)=>{const source=typeof v==='string'?text(v):text(v?.name);if(source)put({kind:'skill',categoryIndex,skillIndex},source);});
  });
  return {expected,groups};
}


export function buildTailoredDraft(original,review,makeId){
  if(!original||!review?.success||review.reviewVersion!==2||!review.quality)throw Error('The verified Python tailoring engine is required.');
  const groups=review.bulletActions, sections=review.sectionReviews, skills=review.skillActions, adds=review.skillAdditions;
  if(![groups,sections,skills,adds].every(Array.isArray))throw Error('Incomplete tailoring response.');
  const operations=[], seen=new Set(), allIds=new Set();
  let count=0;
  const push=(d,op)=>{
    if(!d||!allowed.has(d.action)||!d.reviewId||allIds.has(d.reviewId))throw Error('Missing or duplicate source decision.');
    allIds.add(d.reviewId);count++;
    if(d.action==='keep')return;
    if(d.qualityStatus!=='verified')throw Error('An unverified recommendation cannot be automatically applied.');
    operations.push({...op,id:d.reviewId,action:d.action,original:d.original,value:d.text});
  };
  for(const s of sections){
    if(!visible(original,s.sectionKey)||seen.has('text:'+s.sectionKey))throw Error('Invalid text-section decision.');
    seen.add('text:'+s.sectionKey);
    push(s,{kind:'text',sectionKey:s.sectionKey});
  }
  for(const g of groups){
    if(!visible(original,g.sectionKey)||!Number.isInteger(g.itemIndex)||!Array.isArray(g.bullets)||!Array.isArray(g.additions))throw Error('Invalid resume entry.');
    const prefix=g.sectionKey+':'+g.itemIndex;
    if(seen.has(prefix))throw Error('Duplicate resume entry.');
    seen.add(prefix);
    const indexes=new Set();
    for(const b of g.bullets){
      if(!Number.isInteger(b.bulletIndex)||indexes.has(b.bulletIndex)||!['keep','modify','remove'].includes(b.action))throw Error('Invalid bullet decision.');
      indexes.add(b.bulletIndex);
      push(b,{kind:'bullet',sectionKey:g.sectionKey,itemIndex:g.itemIndex,bulletIndex:b.bulletIndex});
    }
    for(const [i,a] of g.additions.entries()){
      if(!text(a.text)||!text(a.source)||!text(a.verificationReason))throw Error('Unverified new point.');
      operations.push({id:'addition:'+prefix+':'+i,kind:'bulletAdd',action:'add',sectionKey:g.sectionKey,itemIndex:g.itemIndex,value:a.text});
    }
  }
  for(const s of skills){
    const key='skill:'+s.categoryIndex+':'+s.skillIndex;
    if(!visible(original,'skills')||seen.has(key)||!Number.isInteger(s.categoryIndex)||!Number.isInteger(s.skillIndex)||!['keep','modify','remove'].includes(s.action))throw Error('Invalid skill decision.');
    seen.add(key);
    push(s,{kind:'skill',categoryIndex:s.categoryIndex,skillIndex:s.skillIndex});
  }
  for(const [i,s] of adds.entries()){
    if(!visible(original,'skills')||!text(s.name)||!text(s.evidence)||!text(s.verificationReason))throw Error('Unverified new skill.');
    operations.push({id:'skill-add:'+i,kind:'skillAdd',action:'add',category:s.category,value:s.name});
  }
  if(count!==review.reviewedPointCount||count!==review.quality.sourcePointCount||sections.length!==review.reviewedTextSectionCount||skills.length!==review.reviewedSkillCount||groups.reduce((n,g)=>n+g.bullets.length,0)!==review.reviewedBulletCount||operations.length!==review.changedBulletCount||operations.length!==review.quality.verifiedChanges)throw Error('Tailoring coverage or change count does not match.');
  // All mutations happen on a copy, with removals before rewrites and additions.
  // Stable source indexes survive removals. Any conflict rejects the whole copy.
  const order={remove:0,modify:1,add:2};
  let data=clone(original),session={base:clone(original),version:2,history:[],dismissed:[]};
  for(const op of operations.sort((a,b)=>order[a.action]-order[b.action])){
    const result=applyReviewSelection(data,session,{...op,newId:makeId(),newCategoryId:makeId()});
    if(!result.ok)throw Error('Could not safely assemble the tailored resume: '+result.message);
    data=result.data;session=result.session;
  }
  return {resumeData:data,appliedCount:operations.length};
}
