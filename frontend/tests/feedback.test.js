import test from 'node:test';
import assert from 'node:assert/strict';
import {canSubmitFeedback,submissionPayload,feedbackSnoozed,snoozeFeedback,SNOOZE_MS} from '../src/utils/feedbackRules.js';
test('optional feedback supports quick rating or issue and strips everything except allowed fields',()=>{
 assert.equal(canSubmitFeedback({rating:null,category:null,note:''}),false);
 assert.equal(canSubmitFeedback({rating:4,category:null,note:''}),true);
 assert.equal(canSubmitFeedback({rating:null,category:'speed',note:''}),true);
 const result=submissionPayload('unknown',{rating:4,category:null,note:' Great ',resume:'private'},'id',{device:'mobile',browser:'browser',userAgent:'private'});
 assert.deepEqual(result,{submissionId:'id',source:'general',rating:4,category:null,note:'Great',device:'mobile',browser:'browser'});
});
test('dismissal suppresses only contextual prompts for seven days and tolerates blocked storage',()=>{
 const data=new Map(),storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
 assert.equal(feedbackSnoozed(storage,0),false);
 snoozeFeedback(storage,0);assert.equal(feedbackSnoozed(storage,1),true);
 assert.equal(feedbackSnoozed(storage,SNOOZE_MS),false);
 const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
 snoozeFeedback(blocked,10);assert.equal(feedbackSnoozed(blocked,11),true);
});
