const test=require('node:test');
const assert=require('node:assert/strict');
const {route}=require('../utils/pythonAI');
test('draft uses compatibility handler when Python is not configured',async()=>{
 const previous=process.env.AI_ENGINE;
 delete process.env.AI_ENGINE;
 try{
  let called=false;
  await route('tailor',async(req,res)=>{called=true;assert.equal(req.body.mode,'draft');res.json({success:true,engine:'javascript-compat'});})({body:{mode:'draft'}},{json(body){assert.equal(body.engine,'javascript-compat');}});
  assert.equal(called,true);
 }finally{if(previous===undefined)delete process.env.AI_ENGINE;else process.env.AI_ENGINE=previous;}
});
