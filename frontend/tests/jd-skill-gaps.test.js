import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRecommendations} from '../src/utils/recommendationResult.js';
import {applyReviewSelection,undoReviewSelection} from '../src/utils/reviewSession.js';
const base={summary:'Backend developer',skills:[{id:'cat',category:'Programming',items:[{id:'p',name:'Python (Basic)'}]}],sections:[{key:'summary'},{key:'skills'}]};
const keep={id:'P1',kind:'text',sectionKey:'summary',original:'Backend developer',action:'keep',options:[]};
const original={id:'P2',kind:'skill',sectionKey:'skills',categoryIndex:0,skillIndex:0,original:'Python (Basic)',action:'keep',options:[]};
const addition={id:'SUG1',kind:'skillAdd',sectionKey:'skills',category:'Programming',original:'',action:'add',qualityStatus:'needs_confirmation',evidenceStatus:'not_evidenced',matchType:'explicit',jdQuote:'Great SQL skills',options:[{text:'SQL',requiresConfirmation:true}]};
const result={success:true,reviewVersion:3,reviewedPointCount:2,changedPointCount:1,skillSuggestionCount:1,items:[keep,original,addition]};
const session={base,version:2,history:[],dismissed:[]};
test('new JD skill is separate from original coverage and needs explicit confirmation',()=>{
 validateRecommendations(base,result);
 assert.equal(applyReviewSelection(base,session,{...addition,value:'SQL',optionIndex:0,newId:'new'}).ok,false);
 const op={...addition,value:'SQL',optionIndex:0,confirmed:true,newId:'new',newCategoryId:'newCat'};
 const next=applyReviewSelection(base,session,op);assert.equal(next.ok,true);
 assert.deepEqual(next.data.skills[0].items.map(p=>p.name),['Python (Basic)','SQL']);
 assert.deepEqual(undoReviewSelection(next.data,next.session).data,base);
 assert.equal(applyReviewSelection(base,session,{...op,value:'Python'}).ok,false);
});
test('invalid, duplicate and silently verified additions are rejected',()=>{
 for(const patch of [{qualityStatus:'verified'},{options:[{text:'SQL'}]},{options:[{text:'Python',requiresConfirmation:true}]},{action:'modify'}]){
  assert.throws(()=>validateRecommendations(base,{...result,items:[keep,original,{...addition,...patch}]}),/skill suggestion/i);
 }
});
test('first confirmed addition can create a missing skills section; undo restores layout',()=>{
 const noSkills={summary:'Backend developer',sections:[{key:'summary'}]};
 validateRecommendations(noSkills,{...result,reviewedPointCount:1,items:[keep,addition]});
 const s={base:noSkills,version:2,history:[],dismissed:[]};
 const next=applyReviewSelection(noSkills,s,{...addition,value:'SQL',optionIndex:0,confirmed:true,newId:'new',newCategoryId:'cat'});
 assert.equal(next.ok,true);assert.equal(next.data.sections.at(-1).key,'skills');assert.equal(next.data.skills[0].items[0].name,'SQL');
 const another=applyReviewSelection(next.data,next.session,{...addition,id:'SUG2',value:'Docker',optionIndex:0,confirmed:true,newId:'second',newCategoryId:'cat2'});
 assert.equal(another.ok,true);
 assert.deepEqual(undoReviewSelection(next.data,next.session).data,noSkills);
});
