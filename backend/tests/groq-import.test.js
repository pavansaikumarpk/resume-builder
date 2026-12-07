const test=require('node:test');
const assert=require('node:assert/strict');
const axios=require('axios');
process.env.GROQ_API_KEY='fictional-test-key';
const {parseWithGroq}=require('../controllers/import-controller');
test('Groq import uses fast model first, then rejects unsupported facts and falls back',async()=>{
 const source=[{page:1,line:1,text:'Example Student'},{page:1,line:2,text:'Developed Python APIs for 20 users'}];
 const base={personalInfo:{firstName:'Example',lastName:'Student',email:'',phone:'',linkedin:'',github:'',location:''},summary:'Developed Python APIs for 20 users',experience:[],education:[],projects:[],skills:[],certifications:[],customSections:[]};
 const calls=[],original=axios.post;
 axios.post=async(url,body)=>{
  assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(body.response_format.json_schema.strict,true);
  calls.push(body.model);
  const data=calls.length===1?{...base,summary:'Developed Python APIs for 900 users'}:base;
  return {data:{choices:[{finish_reason:'stop',message:{content:JSON.stringify(data)}}]}};
 };
 try{
  const result=await parseWithGroq(source,'[1,1] Example Student\n[1,2] Developed Python APIs for 20 users','Copy source only');
  assert.deepEqual(result,base);
  assert.deepEqual(calls,['openai/gpt-oss-20b','openai/gpt-oss-120b']);
 }finally{axios.post=original;}
});
