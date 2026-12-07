const test=require('node:test');
const assert=require('node:assert/strict');
const {createRecommendations}=require('../utils/recommendations');
const {collectImpactIdeas,usableImpactIdea}=require('../utils/impactIdeas');
const data={experience:[{description:['Built APIs for 20 users']}]};
const jd='Backend developer building reliable and performant APIs';
test('optional ideas are distinct from verified rewrites and need no verifier call if no grounded change',async()=>{
 let calls=0;
 const result=await createRecommendations(data,jd,async(_system,payload)=>{
  calls++;const p=payload.points.find(x=>x.kind==='bullet');
  return {keptIds:payload.points.map(x=>x.id),decisions:[],impactIdeas:[{id:p.id,template:'Built APIs for 20 users, reducing latency by [actual measured percentage]%.',question:'What was the measured latency improvement?'}]};
 });
 assert.equal(calls,1);const p=result.items.find(x=>x.kind==='bullet');
 assert.equal(p.action,'modify');assert.equal(p.qualityStatus,'needs_confirmation');assert.equal(p.options[0].requiresConfirmation,true);
 assert.equal(result.changedPointCount,1);
});
test('unknown IDs, concrete unsupported numbers, and non-bullet ideas are rejected',()=>{
 const p={id:'P1',kind:'bullet',source:'Built APIs for 20 users'};
 const ideas=collectImpactIdeas([{id:'other',template:'Built [actual detail]',question:'What detail?'},{id:'P1',template:'Built APIs for 200 users with [actual technology]',question:'What was used?'}],['P1']);
 assert.equal(ideas.has('other'),false);assert.equal(usableImpactIdea(p,ideas.get('P1')),false);
 assert.equal(usableImpactIdea({...p,kind:'skill'},ideas.get('P1')),false);
});
