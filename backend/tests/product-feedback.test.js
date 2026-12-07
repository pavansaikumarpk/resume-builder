const test=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const {validateFeedback}=require('../utils/productFeedback');
const {createFeedbackRouter}=require('../routes/feedback-routes');
const sample={submissionId:'01234567-89ab-4cde-8fab-0123456789ab',source:'ai_review',rating:4,category:null,note:' Useful suggestions ',device:'mobile',browser:'embedded'};
test('feedback accepts quick rating, issue only, or comment only and expires after 180 days',()=>{
 const now=new Date('2026-12-07T00:00:00Z');
 const row=validateFeedback(sample,now);
 assert.equal(row.note,'Useful suggestions');assert.equal(row.expireAt.toISOString(),'2027-06-05T00:00:00.000Z');
 assert.ok(validateFeedback({...sample,note:''}));
 assert.ok(validateFeedback({...sample,rating:null,category:'speed',note:''}));
 assert.ok(validateFeedback({...sample,rating:null,note:'An idea'}));
});
test('reject extra account fields, malformed IDs, unknown tags, invalid ratings and oversized comments',()=>{
 for(const bad of [{...sample,userId:'x'},{...sample,email:'x'},{...sample,submissionId:'x'},{...sample,rating:6},{...sample,category:'anything'},{...sample,source:'private URL'},{...sample,device:'tablet'},{...sample,browser:'bot'},{...sample,note:'x'.repeat(501)},{...sample,rating:null,note:''}]){
  assert.equal(validateFeedback(bad),null);
 }
});
test('public endpoint stores only validated data and is idempotent on retries; no public read',async()=>{
 const rows=new Map();let fail=false;
 const model={updateOne:async(query,update)=>{if(fail)throw Error('db offline');if(!rows.has(query._id))rows.set(query._id,update.$setOnInsert);}};
 const app=express();app.use('/api/feedback',createFeedbackRouter({model,limiter:(_q,_s,next)=>next()}));
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/feedback';
 const post=(body,ua='Mozilla/5.0 Chrome/120')=>fetch(url,{method:'POST',headers:{'content-type':'application/json','user-agent':ua},body:JSON.stringify(body)});
 try{
  assert.equal((await post(sample)).status,204);assert.equal((await post(sample)).status,204);assert.equal(rows.size,1);
  assert.equal(rows.get(sample.submissionId).source,'ai_review');assert.ok(!Object.hasOwn(rows.get(sample.submissionId),'ip'));
  assert.equal((await post({...sample,token:'secret'})).status,400);
  assert.equal((await post(sample,'Googlebot')).status,400);
  assert.equal((await fetch(url)).status,404);
  fail=true;assert.equal((await post(sample)).status,503);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
