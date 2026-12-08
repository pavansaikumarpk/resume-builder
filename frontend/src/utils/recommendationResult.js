import {sourceInventory} from './tailoredDraft.js';
const clean=v=>typeof v==='string'?v.trim():'';
const addr=p=>JSON.stringify(p.kind==='text'?['text',p.sectionKey]:p.kind==='skill'?['skill',p.categoryIndex,p.skillIndex]:['bullet',p.sectionKey,p.itemIndex,p.bulletIndex]);
export function validateRecommendations(base,result){
 if(!result?.success||result.reviewVersion!==3||!Array.isArray(result.items))throw Error('The recommendation engine returned an incomplete review.');
 const {expected,groups}=sourceInventory(base),ids=new Set();
 let count=0,changes=0;
 for(const p of result.items){
  if(!p||typeof p.id!=='string'||ids.has(p.id)||!['text','bullet','skill','bulletAdd','skillAdd'].includes(p.kind)||!['keep','modify','add','remove'].includes(p.action)||!Array.isArray(p.options)||p.options.length>2)throw Error('Invalid recommendation.');
  ids.add(p.id);
  const newConditional=['bulletAdd','skillAdd'].includes(p.kind)&&p.qualityStatus==='needs_confirmation';
  if(p.kind==='bulletAdd'){
   const target=groups.get(JSON.stringify([p.sectionKey,p.itemIndex]));
   if(p.action!=='add'||!target||(!newConditional&&!target.includes(clean(p.source)))||clean(p.original))throw Error('Unsupported additional point.');
  }else if(p.kind==='skillAdd'){
   if(!newConditional||p.action!=='add'||p.sectionKey!=='skills'||(Array.isArray(base.sections)&&base.sections.length&&!base.sections.some(s=>s.key==='skills'))||clean(p.original))throw Error('Unsupported additional skill.');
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
   if(newConditional){
    const quality=p.basis==='quality'&&p.kind==='bulletAdd'&&!clean(p.jdQuote)&&p.options.every(v=>/\[actual [^\]]+\]/i.test(clean(v.text)))&&![...expected.keys()].some(k=>{const a=JSON.parse(k);return a[0]==='bullet'&&a[1]===p.sectionKey&&a[2]===p.itemIndex;});
    // Source inventory is mutated as decisions are consumed; verify the original inventory instead.
    const emptyTarget=quality&&![...sourceInventory(base).expected.keys()].some(k=>{const a=JSON.parse(k);return a[0]==='bullet'&&a[1]===p.sectionKey&&a[2]===p.itemIndex;});
    if(!conditional.length||conditional.length!==p.options.length||(!clean(p.jdQuote)&&!emptyTarget)||!clean(p.reason))throw Error('New JD content must require confirmation.');
   }else if(conditional.some(v=>p.kind!=='bullet'||p.action!=='modify'||!/\[actual [^\]]+\]/i.test(clean(v.text)))||conditional.length>1)throw Error('Invalid conditional recommendation.');
   if(p.qualityStatus!=='verified'&&!(p.qualityStatus==='needs_confirmation'&&conditional.length===p.options.length&&conditional.length>0))throw Error('Unverified recommendation.');
   if(p.qualityStatus==='verified'&&conditional.length&&conditional.length===p.options.length)throw Error('Unverified recommendation.');
   if(['modify','add'].includes(p.action)&&(!p.options.length||p.options.some(v=>!clean(v?.text))))throw Error('Missing replacement text.');
   if(p.action==='add'&&!['bulletAdd','skillAdd'].includes(p.kind)&&(p.kind!=='text'||clean(p.original)))throw Error('Invalid addition.');
  }
 }
 if(expected.size||count!==result.reviewedPointCount||changes!==result.changedPointCount)throw Error('The review missed one or more original points. Please retry.');
 return result;
}
