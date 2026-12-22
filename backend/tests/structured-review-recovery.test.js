const test=require('node:test');
const assert=require('node:assert/strict');
const axios=require('axios');
const {magicTailor}=require('../controllers/ai-controller');
const {matchesStructuredSchema}=require('../utils/providerErrors');
const {createRecommendations}=require('../utils/recommendations');

const jd='Creative producer operations. Coordinate projects, manage deadlines, collaborate with teams, and deliver quality video content.';
const resume={summary:'Independent filmmaker',experience:[{position:'Filmmaker',description:['Created 5 short films and managed production','Coordinated event videos']}],skills:[{category:'Tools',items:[{name:'ChatGPT'},{name:'Video Editing'}]}]};
const providerError=(code='json_validate_failed')=>Object.assign(new Error('Groq request failed'),{status:400,response:{status:400,data:{error:{code,message:code==='json_validate_failed'?'Failed to generate JSON.':'Provider invalid request'}}}});
const response=content=>({data:{choices:[{finish_reason:'stop',message:{content:JSON.stringify(content)}}]}});
const context={company:'',role:'Creative producer operations',domain:'',domainQuote:'',seniority:'',seniorityQuote:'',priorities:[{name:'Project coordination',kind:'responsibility',jdQuote:'Coordinate projects',evidenceIds:['P2'],gap:''}]};
const kept=p=>({keptIds:p.points.map(x=>x.id),decisions:[],impactIdeas:[],skillRequirements:[]});
async function run(t,handler,input=resume){
 const old=process.env.GROQ_API_KEY;process.env.GROQ_API_KEY='test-key';
 t.after(()=>{if(old===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=old;});
 t.mock.method(axios,'post',handler);
 let status,payload;
 await magicTailor({body:{mode:'recommendations',jobDescription:jd,resumeData:input}},{status(v){status=v;return this},json(v){payload=v;return this}});
 return {status,payload};
}
test('provider structured 400 retries alternate model instead of blaming a valid resume',async t=>{
 const calls=[];
 const r=await run(t,async(_url,body)=>{
  calls.push([body.model,body.response_format.type]);
  const p=JSON.parse(body.messages[1].content);
  if(body.response_format.json_schema.name==='job_context'){
   if(calls.length===1)throw providerError();
   return response(context);
  }
  return response(kept(p));
 });
 assert.equal(r.status,200);
 assert.equal(r.payload.reviewedPointCount,5);
 assert.deepEqual(calls.slice(0,2),[['openai/gpt-oss-20b','json_schema'],['openai/gpt-oss-120b','json_schema']]);
});
test('both strict models can recover through JSON mode only with a locally valid strict schema',async t=>{
 const calls=[];
 const r=await run(t,async(_url,body)=>{
  const p=JSON.parse(body.messages[1].content);
  calls.push(body.response_format.type);
  if(p.candidatePoints)return response(context);
  if(body.response_format.type==='json_schema')throw providerError();
  assert.match(body.messages[0].content,/including every required field/);
  return response(kept(p));
 });
 assert.equal(r.status,200);
 assert.equal(r.payload.reviewedPointCount,5);
 assert.deepEqual(calls,['json_schema','json_schema','json_schema','json_object']);
});
test('malformed compatibility JSON is never accepted as a complete review',async t=>{
 const r=await run(t,async(_url,body)=>{
  const p=JSON.parse(body.messages[1].content);
  if(p.candidatePoints)return response(context);
  if(body.response_format.type==='json_schema')throw providerError();
  return response({keptIds:p.points.map(x=>x.id),decisions:[]}); // missing required arrays
 });
 assert.equal(r.status,502);
 assert.equal(r.payload.success,false);
 assert.match(r.payload.error,/complete|validated|review/i);
 assert.equal(r.payload.items,undefined);
});
test('non-structured provider HTTP 400 is a gateway error, not invalid resume data',async t=>{
 let calls=0;
 const r=await run(t,async()=>{calls++;throw providerError('invalid_request_error');});
 assert.equal(calls,1);
 assert.equal(r.status,502);
 assert.match(r.payload.error,/AI provider/);
 assert.doesNotMatch(r.payload.error,/check your resume/i);
});
test('optional job-context failure does not prevent a complete grounded review',async t=>{
 const r=await run(t,async(_url,body)=>{
  const p=JSON.parse(body.messages[1].content);
  if(p.candidatePoints)throw providerError();
  assert.equal(p.jobContext,undefined);
  return response(kept(p));
 });
 assert.equal(r.status,200);
 assert.equal(r.payload.jobContextStatus,'unavailable');
 assert.equal(r.payload.reviewedPointCount,5);
});
test('compatibility response validates required properties, enum, boolean and unknown fields',()=>{
 const schema={type:'object',required:['action','approved'],additionalProperties:false,properties:{action:{type:'string',enum:['keep']},approved:{type:'boolean'}}};
 assert.equal(matchesStructuredSchema({action:'keep',approved:true},schema),true);
 assert.equal(matchesStructuredSchema({action:'remove',approved:true},schema),false);
 assert.equal(matchesStructuredSchema({action:'keep',approved:'true'},schema),false);
 assert.equal(matchesStructuredSchema({action:'keep',approved:true,extra:1},schema),false);
});
test('47-point creative resume reviews all points in two draft batches, not three',async()=>{
 const data={summary:'Creative producer',experience:[{position:'Producer',description:Array.from({length:13},(_,i)=>'Created media project '+i)}],skills:[{category:'Creative production',items:Array.from({length:33},(_,i)=>({name:'Skill '+i}))}]};
 const sizes=[];
 const out=await createRecommendations(data,jd,async(_system,payload)=>{
  sizes.push(payload.points.length);return kept(payload);
 });
 assert.deepEqual(sizes,[36,11]);
 assert.equal(out.reviewedPointCount,47);
 assert.equal(new Set(out.items.map(v=>v.id)).size,47);
});

test('successful JSON recovery is reused only within a single multi-batch review',async t=>{
 const data={summary:'Creative producer',experience:[{position:'Producer',description:Array.from({length:13},(_,i)=>'Created media project '+i)}],skills:[{category:'Creative production',items:Array.from({length:33},(_,i)=>({name:'Skill '+i}))}]};
 const calls=[];
 const handler=async(_url,body)=>{
  calls.push(body.response_format.type);
  const p=JSON.parse(body.messages[1].content);
  if(body.response_format.type==='json_schema')throw providerError();
  return response(p.candidatePoints?context:kept(p));
 };
 const answer=await run(t,handler,data);
 assert.equal(answer.status,200);
 assert.equal(answer.payload.reviewedPointCount,47);
 assert.deepEqual(calls,['json_schema','json_schema','json_object','json_object','json_object']);
});

for(const [code,input] of [
 ['REVIEW_EMPTY',{summary:''}],
 ['REVIEW_POINT_LIMIT',{skills:Array.from({length:97},(_,i)=>'Skill '+i)}],
 ['REVIEW_EVIDENCE_LIMIT',{summary:'a'.repeat(46000)}],
 ['INVALID_RESUME_STRUCTURE',{'x.y':'invalid'}],
 ['RESUME_TOO_LARGE',{summary:'a'.repeat(90000),importedText:'b'.repeat(92000)}]
]){
 test('reports '+code+' locally without sending a provider request',async t=>{
  let called=false;
  const r=await run(t,async()=>{called=true;throw Error('Unexpected request');},input);
  assert.equal(called,false);
  assert.equal(r.status,400);
  assert.equal(r.payload.code,code);
  assert.doesNotMatch(r.payload.error,/Check your resume and job description/i);
 });
}
