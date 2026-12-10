const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeJobContext,analyzeJobContext}=require('../utils/jobContext');
const {createRecommendations}=require('../utils/recommendations');
const jd='About Revolut. Applied AI Engineer. Own product vision, strategy and roadmap for AI-powered solutions. Build and deploy NLP and AI assistants. Experience owning machine learning projects. Knowledge of Python and SQL. Set success metrics.';
const raw={company:'Revolut',role:'Applied AI Engineer',domain:'AI products',domainQuote:'AI-powered solutions',seniority:'',seniorityQuote:'',priorities:[{name:'Product ownership',kind:'responsibility',jdQuote:'Own product vision, strategy and roadmap',evidenceIds:['P2','invented'],gap:'Provide actual product roadmap ownership if applicable.'},{name:'LLM delivery',kind:'responsibility',jdQuote:'Build and deploy NLP and AI assistants',evidenceIds:[],gap:'No assistant deployment established.'}]};
test('posting-only company role and quotes, valid evidence IDs, hallucinated requirement removed',()=>{
 const points=[{id:'P2',source:'Built a backend API'}];
 const context=normalizeJobContext({...raw,company:'Wrong Corp',seniority:'Senior',seniorityQuote:'Not in JD',priorities:[...raw.priorities,{name:'AWS',kind:'requirement',jdQuote:'AWS experience',evidenceIds:[],gap:''}]},jd,points);
 assert.equal(context.company,'');assert.equal(context.role,'Applied AI Engineer');assert.equal(context.seniority,'');
 assert.equal(context.priorities.length,2);assert.deepEqual(context.priorities[0].evidenceIds,['P2']);
});
test('job interpretation runs before draft and reaches independent verification',async()=>{
 const base={summary:'Backend developer',experience:[{description:['Built APIs for 20 users']}],skills:['Python']};
 const phases=[];
 const result=await createRecommendations(base,jd,async(_system,payload,_tokens,options)=>{
  phases.push(options.schemaName);
  if(options.schemaName==='job_context')return raw;
  assert.equal(payload.jobContext.company,'Revolut');assert.equal(payload.jobContext.priorities[0].name,'Product ownership');
  if(payload.points)return {keptIds:payload.points.filter(p=>p.id!=='P2').map(p=>p.id),decisions:[{id:'P2',action:'modify',options:['Developed APIs supporting 20 users'],reason:'Highlights delivery',jdQuote:'AI-powered solutions'}],impactIdeas:[],skillRequirements:[]};
  return {verdicts:payload.proposals.map(p=>({id:p.id,approved:true,impact:'medium',reason:'Transferable backend evidence'}))};
 },{includeSkillGaps:true,includeJobContext:true});
 assert.deepEqual(phases,['job_context','recommendation_decisions','recommendation_verdicts']);
 assert.equal(result.jobContextStatus,'analyzed');assert.equal(result.jobContext.company,'Revolut');
 assert.ok(result.items.some(p=>p.kind==='skillAdd'));
});
test('invalid interpretation cannot masquerade as a completed company analysis',async()=>{
 let calls=0;
 assert.equal(await analyzeJobContext(jd,[],async()=>{calls++;return {...raw,priorities:[]};}),null);
 assert.equal(calls,2);
});
