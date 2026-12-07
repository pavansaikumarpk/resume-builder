import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRecommendations} from '../src/utils/recommendationResult.js';
import {applyReviewSelection} from '../src/utils/reviewSession.js';
const base={sections:[{key:'experience'}],experience:[{description:['Built APIs']}]};
const idea={id:'P1',kind:'bullet',sectionKey:'experience',itemIndex:0,bulletIndex:0,original:'Built APIs',action:'modify',qualityStatus:'needs_confirmation',options:[{text:'Built APIs serving [actual number of users] users',requiresConfirmation:true}]};
const result={success:true,reviewVersion:3,reviewedPointCount:1,changedPointCount:1,items:[idea]};
test('conditional option requires resolved placeholders and explicit confirmation',()=>{
 validateRecommendations(base,result);
 const session={base,version:2,history:[],dismissed:[]};
 assert.equal(applyReviewSelection(base,session,{...idea,value:idea.options[0].text,optionIndex:0,confirmed:true}).ok,false);
 assert.equal(applyReviewSelection(base,session,{...idea,value:'Built APIs serving 40 users',optionIndex:0}).ok,false);
 const next=applyReviewSelection(base,session,{...idea,value:'Built APIs serving 40 users',optionIndex:0,confirmed:true});
 assert.equal(next.ok,true);assert.equal(next.data.experience[0].description[0],'Built APIs serving 40 users');
});
