const test=require('node:test');
const assert=require('node:assert/strict');
const {route}=require('../utils/pythonAI');
test('one-click draft fails before invoking legacy AI when Python is disabled',async()=>{
 const previous=process.env.AI_ENGINE;
 delete process.env.AI_ENGINE;
 try{
  let status=200,payload;
  await route('tailor',()=>{throw Error('Legacy provider must not be called');})({body:{mode:'draft'}},{status(code){status=code;return this;},json(body){payload=body;return this;}});
  assert.equal(status,503);assert.equal(payload.success,false);
 }finally{if(previous===undefined)delete process.env.AI_ENGINE;else process.env.AI_ENGINE=previous;}
});
