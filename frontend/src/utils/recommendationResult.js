import {sourceInventory} from './tailoredDraft.js';
import {gapSkillKey,existingSkillNames,alreadyListed} from './skillGapIdentity.js';
const clean=v=>typeof v==='string'?v.trim():'';
const addr=p=>JSON.stringify(p.kind==='text'?['text',p.sectionKey]:p.kind==='skill'?['skill',p.categoryIndex,p.skillIndex]:['bullet',p.sectionKey,p.itemIndex,p.bulletIndex]);
export function validateRecommendations(base,result){
 if(!result?.success||result.reviewVersion!==3||!Array.isArray(result.items))throw Error('The recommendation engine returned an incomplete review.');
 const {expected,groups}=sourceInventory(base),ids=new Set(),newSkills=new Set();
 const skillNames=existingSkillNames(base.skills);
 let count=0,changes=0;
 for(const p of result.items){
  if(!p||typeof p.id!=='string'||ids.has(p.id)||!['text','bullet','skill','bulletAdd','skillAdd'].includes(p.kind)||!['keep','modify','add','remove'].includes(p.action)||!Array.isArray(p.options)||p.options.length>2)throw Error('Invalid recommendation.');
  ids.add(p.id);
  if(p.kind==='skillAdd'){
   const name=clean(p.options[0]?.text),key=gapSkillKey(name);
   if(p.sectionKey!=='skills'||p.action!=='add'||clean(p.original)||!name||name.length>80||!key||newSkills.has(key)||alreadyListed(name,skillNames)||!clean(p.category)||clean(p.category).length>50||!clean(p.jdQuote)||clean(p.jdQuote).length>240||!['mentioned_elsewhere','not_evidenced'].includes(p.evidenceStatus)||(p.matchType!==undefined&&!['explicit','related'].includes(p.matchType))||p.options.length!==1||p.options[0]?.requiresConfirmation!==true||p.qualityStatus!=='needs_confirmation')throw Error('Invalid new skill suggestion.');
   newSkills.add(key);
  }else if(p.kind==='bulletAdd'){
   if(p.action!=='add'||!groups.get(JSON.stringify([p.sectionKey,p.itemIndex]))?.includes(clean(p.source)))throw Error('Unsupported additional point.');
  }else{
   const key=addr(p);
   if(!expected.has(key)||expected.get(key)!==clean(p.original))throw Error('A recommendation did not match its original point.');
   expected.delete(key);count++;
  }
  if(['keep','remove'].includes(p.action)&&p.options.length)throw Error('Unexpected replacement options.');
  if(p.action!=='keep'){
   changes++;
   if(p.action==='remove'&&!clean(p.original))throw Error('Invalid removal.');
   if(p.action==='modify'&&!clean(p.original))throw Error('Invalid replacement.');
   const conditional=p.options.filter(v=>v?.requiresConfirmation===true);
   if(conditional.some(v=>p.kind==='skillAdd'?p.action!=='add':p.kind!=='bullet'||p.action!=='modify'||!/\[actual [^\]]+\]/i.test(clean(v.text)))||conditional.length>1)throw Error('Invalid conditional recommendation.');
   if(p.qualityStatus!=='verified'&&!(p.qualityStatus==='needs_confirmation'&&p.options.length===1&&conditional.length===1))throw Error('Unverified recommendation.');
   if(p.qualityStatus==='verified'&&conditional.length&&conditional.length===p.options.length)throw Error('Unverified recommendation.');
   if(['modify','add'].includes(p.action)&&(!p.options.length||p.options.some(v=>!clean(v?.text))))throw Error('Missing replacement text.');
   if(p.action==='add'&&!['bulletAdd','skillAdd'].includes(p.kind)&&(p.kind!=='text'||clean(p.original)))throw Error('Invalid addition.');
  }
 }
 if(result.jobContext){
   const c=result.jobContext, validText=(x,n)=>typeof x==='string'&&x.length<=n;
   if(!['company','role','domain','seniority'].every(k=>validText(c[k],100))||!['domainQuote','seniorityQuote'].every(k=>validText(c[k],220))||!Array.isArray(c.priorities)||!c.priorities.length||c.priorities.length>7||c.priorities.some(p=>!p||!validText(p.name,90)||!clean(p.name)||!validText(p.jdQuote,220)||!clean(p.jdQuote)||!validText(p.gap,160)||!['requirement','responsibility','preferred'].includes(p.kind)||!Array.isArray(p.evidenceIds)||p.evidenceIds.length>3||p.evidenceIds.some(id=>!result.items.some(x=>x.id===id&&x.kind!=='skillAdd'&&x.kind!=='bulletAdd'&&clean(x.original)))))throw Error('Invalid target job analysis.');
 }
 if(result.skillSuggestionCount!==undefined&&result.skillSuggestionCount!==newSkills.size)throw Error('Incomplete skill suggestions.');
 if(expected.size||count!==result.reviewedPointCount||changes!==result.changedPointCount)throw Error('The review missed one or more original points. Please retry.');
 return result;
}
