import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRecommendations} from '../src/utils/recommendationResult.js';
import {applyReviewSelection,undoReviewSelection} from '../src/utils/reviewSession.js';
const base={summary:'Developer',experience:[{description:['Remove me','','Built APIs']}],sections:[{key:'summary'},{key:'experience'}]};
const keep={id:'P1',kind:'text',sectionKey:'summary',original:'Developer',action:'keep',options:[]};
const remove={id:'P2',kind:'bullet',sectionKey:'experience',itemIndex:0,bulletIndex:0,original:'Remove me',action:'remove',options:[],qualityStatus:'verified'};
const replace={id:'P3',kind:'bullet',sectionKey:'experience',itemIndex:0,bulletIndex:2,original:'Built APIs',action:'modify',options:[{text:'Developed APIs'},{text:'Implemented backend APIs'}],qualityStatus:'verified'};
const result=()=>({success:true,reviewVersion:3,reviewedPointCount:3,changedPointCount:2,items:[keep,remove,replace]});
test('recommendations never mutate source; user may choose second option after removal',()=>{
 const r=validateRecommendations(base,result());
 assert.equal(base.experience[0].description[2],'Built APIs');
 let s={base,version:2,history:[],dismissed:[]};
 let x=applyReviewSelection(base,s,r.items[1]);assert.equal(x.ok,true);
 x=applyReviewSelection(x.data,x.session,{...r.items[2],value:r.items[2].options[1].text});assert.equal(x.ok,true);
 assert.deepEqual(x.data.experience[0].description,['','Implemented backend APIs']);
 assert.deepEqual(undoReviewSelection(x.data,x.session).data.experience[0].description,['','Built APIs']);
});
test('omitted kept source is rejected even when counts agree',()=>{
 const r=result();r.items.shift();r.reviewedPointCount--;assert.throws(()=>validateRecommendations(base,r),/missed/);
});
test('wrong source and unverified alternatives are rejected',()=>{
 const r=result();r.items[2]={...replace,original:'Other'};assert.throws(()=>validateRecommendations(base,r),/original/);
 const q=result();q.items[2]={...replace,qualityStatus:'pending'};assert.throws(()=>validateRecommendations(base,q),/Unverified/);
});
