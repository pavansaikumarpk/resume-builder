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
 await magicTailor({body:{mode:'recommendations',jobDescription:jd,resumeData:input}},{set(){return this},status(v){status=v;return this},json(v){payload=v;return this}});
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
 const data={summary:'Creative producer',experience:[{position:'Producer',description:Array.from({length:13},(_,i)=>'Created media project '+i)}],skills:[{category:'Creative production',items:Array.from({length:36},(_,i)=>({name:'Skill '+i}))}]};
 const calls=[];
 const handler=async(_url,body)=>{
  calls.push(body.response_format.type);
  const p=JSON.parse(body.messages[1].content);
  if(body.response_format.type==='json_schema')throw providerError();
  return response(p.candidatePoints?context:kept(p));
 };
 const answer=await run(t,handler,data);
 assert.equal(answer.status,200);
 assert.equal(answer.payload.reviewedPointCount,50);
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

const creative={summary:'Creative producer',experience:[{position:'Director',description:Array.from({length:9},(_,i)=>'Produced short film '+i)}],skills:Array.from({length:33},(_,i)=>'Creative tool '+i)};
test('incomplete large drafts recover with exact smaller batches and one skills extraction',async()=>{
 const sizes=[];
 const result=await createRecommendations(creative,jd,async(_,p)=>{
  sizes.push([p.points.length,p.extractSkills]);
  const out=kept(p);
  if(p.points.length>18)out.keptIds.pop();
  else assert.deepEqual(p.expectedIds,p.points.map(v=>v.id));
  return out;
 },{includeSkillGaps:true});
 assert.deepEqual(sizes,[[36,true],[18,true],[18,false],[7,false]]);
 assert.equal(new Set(result.items.map(v=>v.id)).size,43);
});
test('split verification still requires an independent verdict for every option',async()=>{
 const sizes=[];
 const result=await createRecommendations({experience:creative.experience},jd,async(_,p)=>{
  if(p.points)return {decisions:p.points.map(v=>({id:v.id,action:'modify',options:[v.source+' for release'],reason:'Focus on production'}))};
  sizes.push(p.proposals.length);
  if(p.proposals.length>5)throw providerError();
  return {verdicts:p.proposals.map(v=>({id:v.id,approved:true,impact:'high',reason:'Clearer'}))};
 });
 assert.deepEqual(sizes,[9,5,4]);
 assert.equal(result.changedPointCount,9);
});
test('persistent duplicate IDs fail closed with bounded calls',async()=>{
 let calls=0;
 await assert.rejects(createRecommendations(creative,jd,async(_,p)=>{
  calls++;
  const out=kept(p);
  out.keptIds[0]=out.keptIds[1];
  return out;
 }),e=>e.status===502&&e.reviewPhase==='decisions');
 assert.equal(calls,2);
});

const {createQuotaGuard}=require('../utils/groqQuota');
const busy=seconds=>Object.assign(Error('limited'),{response:{status:429,headers:{'retry-after':seconds}}});
test('43 points with many skills use one draft, retain independent verification and resume after short throttling',async t=>{
 const phases=[];
 const answer=await run(t,async(_url,body)=>{
  const p=JSON.parse(body.messages[1].content);
  if(p.candidatePoints){phases.push('context');return response(context);}
  if(p.points){
   phases.push('draft');
   const out={...kept(p),jobContext:context};
   out.decisions.push({id:out.keptIds.shift(),action:'modify',options:['Producer of short films'],reason:'Specific',jdQuote:''});
   return response(out);
  }
  phases.push('verify');
  if(phases.length<=3)throw busy('0.05');
  return response({verdicts:p.proposals.map(v=>({id:v.id,approved:true,impact:'high',reason:'Specific'}))});
 },creative);
 assert.deepEqual(phases,['draft','verify','verify','verify']);
 assert.equal(answer.status,200);
 assert.equal(answer.payload.reviewedPointCount,43);
 assert.equal(answer.payload.jobContextStatus,'analyzed');
 assert.equal(answer.payload.items[0].qualityStatus,'verified');
});
test('long cooldown blocks repeat requests and reports earliest available model',async()=>{
 let now=0,posts=0;
 const q=createQuotaGuard(()=>now,()=>assert.fail('long delays must not block the request'));
 const send=async()=>{
  for(const model of ['a','b']){
   try{return await q.request(model,async()=>{posts++;throw busy(model==='a'?120:300);});}
   catch(e){if(model==='b')throw e;}
  }
 };
 for(const seconds of [120,110]){
  await assert.rejects(q.run(['a','b'],{deadline:70000},new AbortController().signal,send),e=>e.response.headers['retry-after']===String(seconds));
  now+=10000;
 }
 assert.equal(posts,2);
});
test('no blind retry without provider timing or with insufficient deadline',async()=>{
 for(const seconds of [undefined,12]){
  const q=createQuotaGuard(()=>0,()=>assert.fail('unexpected wait'));
  let calls=0;
  await assert.rejects(q.run(['a'],{deadline:15000},new AbortController().signal,()=>q.request('a',async()=>{calls++;throw busy(seconds);})),e=>e.response.status===429);
  assert.equal(calls,1);
 }
});

test('24-second cooldown resumes the same request within its original deadline',async()=>{
 let now=0,calls=0;
 const q=createQuotaGuard(()=>now,async ms=>{now+=ms;});
 const send=async()=>{
  for(const model of ['a','b']){
   try{return await q.request(model,async()=>{
    calls++;
    if(now<24000)throw busy(model==='a'?24:35);
    return 'verified';
   });}catch(e){if(model==='b')throw e;}
  }
 };
 assert.equal(await q.run(['a','b'],{deadline:70000},new AbortController().signal,send),'verified');
 assert.equal(calls,3);
 assert.equal(now,24100);
});

test('after 429 identical authenticated review resumes verification without redrafting',async()=>{
 const {createReviewCache}=require('../utils/reviewCache');
 let now=0;
 const cache=createReviewCache({now:()=>now});
 const phases=[];
 let blocked=true;
 function review(user,posting=jd){
  return cache.run(user,'recommendations',creative,posting,progress=>createRecommendations(creative,posting,async(_,p)=>{
   if(p.candidatePoints){phases.push('context');return context;}
   if(p.points){
    phases.push('draft');
    const out={...kept(p),jobContext:context};
    out.decisions.push({id:out.keptIds.shift(),action:'modify',options:['Producer of short films'],reason:'Specific',jdQuote:''});
    return out;
   }
   phases.push('verify');
   if(blocked)throw busy(24);
   return {verdicts:p.proposals.map(v=>({id:v.id,approved:true,impact:'high',reason:'Specific'}))};
  },{includeJobContext:true,includeSkillGaps:true,progress}));
 }
 await assert.rejects(review('one'),e=>e.response.status===429);
 blocked=false;
 now+=25000;
 const result=await review('one');
 assert.deepEqual(phases,['draft','verify','verify']);
 assert.equal(result.items[0].qualityStatus,'verified');
 assert.equal(result.reviewedPointCount,43);
 blocked=true;
 await assert.rejects(review('two'));
 blocked=false;
 await review('two',jd+' More details');
 now+=121000;
 await review('two');
 assert.deepEqual(phases.slice(3),Array(3).fill(['draft','verify']).flat());
});

test('single draft returns grounded job context and reviews every point without a separate analysis request',async t=>{
 const calls=[];
 const answer=await run(t,async(_url,body)=>{
  const p=JSON.parse(body.messages[1].content);
  calls.push(body.model);
  if(p.points){
   assert.equal(p.points.length,10);
   assert.equal(p.listedSkills.length,33);
   assert.ok(p.points.every(v=>v.kind!=='skill'));
   const out={...kept(p),jobContext:context};
   out.decisions.push({id:out.keptIds.shift(),action:'modify',options:['Producer of short films'],reason:'Specific',jdQuote:''});
   assert.ok(matchesStructuredSchema(out,body.response_format.json_schema.schema));
   return response(out);
  }
  assert.equal(p.listedSkills.length,33);
  assert.equal(p.jobContext.priorities[0].jdQuote,'Coordinate projects');
  return response({verdicts:p.proposals.map(v=>({id:v.id,approved:false,impact:'low',reason:'Unsupported'}))});
 },creative);
 assert.deepEqual(calls,['openai/gpt-oss-120b','openai/gpt-oss-20b']);
 assert.equal(answer.status,200);
 assert.equal(answer.payload.reviewedPointCount,43);
 assert.equal(answer.payload.changedPointCount,0);
});
test('incomplete draft and verification each recover with exact keyed replies',async t=>{
 const stages=[];
 const answer=await run(t,async(_url,body)=>{
  const p=JSON.parse(body.messages[1].content);
  if(p.candidatePoints)return response(context);
  const {schema,name}=body.response_format.json_schema;
  stages.push(name);
  if(name==='recommendation_decisions')return response({...kept(p),keptIds:[]});
  if(name==='recommendation_verdicts')return response({verdicts:[]});
  assert.deepEqual(schema.properties.rows.required,p.expectedIds);
  const rows=Object.fromEntries(p.expectedIds.map(id=>[id,p.points?
   (id==='P1'?{action:'modify',text:'Independent director of short films',reason:'More specific'}:{action:'keep',text:'',reason:''})
   :{approved:true,impact:'high',reason:'Supported'}]));
  return response({rows});
 });
 assert.equal(answer.status,200);
 assert.equal(answer.payload.reviewedPointCount,5);
 assert.equal(answer.payload.items[0].qualityStatus,'verified');
 assert.deepEqual(stages,['recommendation_decisions','recommendation_decisions_repair','recommendation_verdicts','recommendation_verdicts_repair']);
});
test('repair rejects omitted or foreign keys and identifies the stage',async t=>{
 const answer=await run(t,async(_url,body)=>{
  const p=JSON.parse(body.messages[1].content);
  if(p.candidatePoints)return response(context);
  if(!body.response_format.json_schema.name.endsWith('_repair'))return response({...kept(p),keptIds:[]});
  return response({rows:{P999:{action:'keep',text:'',reason:''}}});
 });
 assert.equal(answer.status,502);
 assert.match(answer.payload.error,/drafting.*fields/);
 assert.equal(answer.payload.items,undefined);
});
test('named editing tools remain candidate-confirmed gaps even when the AI omits them',async()=>{
 const out=await createRecommendations(creative,'Proficiency in Premiere Pro, DaVinci Resolve and After Effects.',async(_,p)=>kept(p),{includeSkillGaps:true});
 const gaps=out.items.filter(r=>r.kind==='skillAdd');
 assert.equal(gaps.length,3);
 assert.ok(gaps.every(r=>r.options[0].requiresConfirmation));
});
test('single throttled model still honors its 18-second cooldown after an alternate failure',async()=>{
 let now=0,attempts=0;
 const q=createQuotaGuard(()=>now,async ms=>{now+=ms;});
 const result=await q.run(['a','b'],{deadline:70000},new AbortController().signal,async()=>{
  attempts++;
  try{await q.request('a',async()=>{throw providerError();});}catch(e){assert.equal(e.response.status,400);}
  return q.request('b',async()=>{if(now<18000)throw busy(18);return 'ok';});
 });
 assert.equal(result,'ok');
 assert.equal(attempts,2);
 assert.equal(now,18100);
});
test('local skill matching preserves original IDs and exposes only narrative IDs for drafting',async()=>{
 const data={...creative,skills:['Video Editing','C++','Java',...creative.skills]};
 const result=await createRecommendations(data,jd+' Video editing and JavaScript.',async(_,p)=>{
  assert.equal(p.listedSkills.length,36);
  assert.equal(p.points.length,10);
  return {...kept(p),jobContext:context};
 },{includeSkillGaps:true,includeJobContext:true});
 assert.equal(result.reviewedPointCount,46);
 assert.equal(result.localSkillCount,36);
 const skills=result.items.filter(v=>v.kind==='skill');
 assert.equal(skills.length,36);
 assert.ok(skills.every(v=>v.action==='keep'&&v.original===v.source));
 assert.match(skills[0].reason,/appears/);
 assert.match(skills[2].reason,/No exact/);
});

test('throttled repair never restarts the rejected full draft on an identical retry',async()=>{
 const {createReviewCache}=require('../utils/reviewCache');
 const cache=createReviewCache();
 const sizes=[];
 const runAgain=()=>cache.run('qa','recommendations',creative,jd,progress=>createRecommendations(creative,jd,async(_,p)=>{
  sizes.push(p.points.length);
  if(p.points.length===10)return {...kept(p),keptIds:[]};
  if(sizes.length===3)throw busy(18);
  return kept(p);
 },{includeJobContext:true,progress}));
 await assert.rejects(runAgain(),e=>e.response.status===429);
 const result=await runAgain();
 assert.equal(result.reviewedPointCount,43);
 assert.deepEqual(sizes,[10,5,5,5]);
});

test('only quota units reach the user, never the provider account or raw error',async t=>{
 const result=await run(t,async()=>{
  const e=busy('120');
  e.response.data={error:{message:'organization SECRET_ACCOUNT on tokens per minute (TPM): Limit 8000, Used 7900'}};
  throw e;
 });
 assert.equal(result.status,429);
 assert.match(result.payload.error,/tokens per minute/);
 assert.doesNotMatch(JSON.stringify(result.payload),/SECRET_ACCOUNT|7900/);
});

test('retry reuses only validated work after a transient failure during verification',async()=>{
 const {createReviewCache}=require('../utils/reviewCache');
 for(const failure of [{response:{status:503}},{code:'ETIMEDOUT'},{code:'ECONNRESET'},{code:'ERR_CANCELED'},{response:{status:401}}]){
  const cache=createReviewCache();
  let drafts=0,checks=0;
  const run=()=>cache.run('one','recommendations',creative,jd,progress=>
   createRecommendations(creative,jd,async(_,p)=>{
    if(p.candidatePoints)return context;
    if(p.points){
     drafts++;
     const out={...kept(p),jobContext:context};
     out.decisions.push({id:out.keptIds.shift(),action:'modify',options:['Producer of short films'],reason:'Specific',jdQuote:''});
     return out;
    }
    if(++checks===1)throw Object.assign(Error('interrupted'),failure);
    return {verdicts:p.proposals.map(v=>({id:v.id,approved:true,impact:'high',reason:'Specific'}))};
   },{progress,includeJobContext:true,includeSkillGaps:true}));
  await assert.rejects(run());
  assert.equal((await run()).items[0].qualityStatus,'verified');
  assert.equal(checks,2);
  assert.equal(drafts,failure.response?.status===401?2:1);
 }
});
