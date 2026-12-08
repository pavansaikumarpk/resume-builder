import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRecommendations} from '../src/utils/recommendationResult.js';
import {applyReviewSelection,undoReviewSelection} from '../src/utils/reviewSession.js';
const base={summary:'Developer',experience:[{company:'Example employer',description:[]}],skills:[]};
const keep={id:'P1',kind:'text',sectionKey:'summary',original:'Developer',action:'keep',options:[]};
const common={action:'add',original:'',qualityStatus:'needs_confirmation',reason:'Matches JD',jdQuote:'Use Docker'};
const bullet={...common,id:'J1',kind:'bulletAdd',sectionKey:'experience',itemIndex:0,options:[{text:'Used Docker to package application services for consistent deployment.',requiresConfirmation:true}]};
const skill={...common,id:'J2',kind:'skillAdd',sectionKey:'skills',category:'Tools',options:[{text:'Docker',requiresConfirmation:true}]};
const result=(items=[keep,bullet,skill])=>({success:true,reviewVersion:3,reviewedPointCount:1,changedPointCount:items.length-1,items});
test('new conditional skills and bullets are accepted, not auto-applied, confirm then undo',()=>{
 const r=validateRecommendations(base,result()),session={base,version:2,history:[],dismissed:[]};
 assert.equal(applyReviewSelection(base,session,{...bullet,value:bullet.options[0].text,optionIndex:0}).ok,false);
 const a=applyReviewSelection(base,session,{...bullet,value:bullet.options[0].text,optionIndex:0,confirmed:true});
 assert.ok(a.ok);assert.equal(a.data.experience[0].description.length,1);
 const b=applyReviewSelection(a.data,a.session,{...skill,value:'Docker',optionIndex:0,confirmed:true,newId:'s',newCategoryId:'c'});
 assert.ok(b.ok);assert.equal(b.data.skills[0].items[0].name,'Docker');
 assert.deepEqual(undoReviewSelection(b.data,b.session).data,a.data);assert.deepEqual(base.skills,[]);
 assert.equal(r.changedPointCount,2);
});
test('reject addition with invalid target or missing confirmation flag',()=>{
 assert.throws(()=>validateRecommendations(base,result([keep,{...bullet,itemIndex:4}])),/Unsupported/);
 assert.throws(()=>validateRecommendations(base,result([keep,{...skill,options:[{text:'Docker'}]}])),/confirmation/);
});

test('empty-entry coaching does not require an invented JD quote, but cannot target nonempty entries',()=>{
 const quality={...bullet,basis:'quality',jdQuote:'',options:[{text:'Completed [actual task] using [actual tools]',requiresConfirmation:true}]};
 assert.doesNotThrow(()=>validateRecommendations(base,result([keep,quality])));
 const populated={...base,experience:[{company:'Example employer',description:['Actual task']}]};
 const old={id:'P2',kind:'bullet',sectionKey:'experience',itemIndex:0,bulletIndex:0,original:'Actual task',action:'keep',options:[]};
 assert.throws(()=>validateRecommendations(populated,{...result([keep,old,quality]),reviewedPointCount:2,changedPointCount:1}),/confirmation/);
});
