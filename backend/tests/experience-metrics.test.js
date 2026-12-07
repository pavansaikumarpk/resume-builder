const test=require('node:test');
const assert=require('node:assert/strict');
const {validateMetric,durationBucket}=require('../utils/experienceMetrics');
const sample={event:'signup_http',outcome:'ok',device:'mobile',browser:'embedded',elapsedMs:1500};
test('aggregated counter key contains only fixed fields and server date',()=>{
 const a=validateMetric(sample,new Date('2026-12-07T19:00:00Z'));
 assert.equal(a.date,'2026-12-08');assert.equal(a.bucket,'1-3s');
 assert.equal(a.id,'2026-12-08|signup_http|ok|mobile|embedded|1-3s');
 assert.equal(a.expireAt.toISOString(),'2027-03-07T19:00:00.000Z');
});
test('unknown fields, event names, bots and excessive timings rejected',()=>{
 for(const bad of [{...sample,email:'x@example.org'},{...sample,event:'/resume/id'},{...sample,browser:'bot'},{...sample,elapsedMs:180001},{...sample,outcome:'arbitrary error text'},{...sample,elapsedMs:NaN}]){
  assert.equal(validateMetric(bad),null);
 }
});
test('duration buckets distinguish slow and timed-out user actions',()=>{
 assert.equal(durationBucket(0),'none');assert.equal(durationBucket(250),'250ms-1s');assert.equal(durationBucket(3000),'3-10s');assert.equal(durationBucket(60001),'60s-plus');
});
