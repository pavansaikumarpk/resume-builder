const test=require('node:test');
const assert=require('node:assert/strict');
const {createRecommendations}=require('../utils/recommendations');
const jd='Python backend engineer. Develop REST APIs, automate testing, and use Docker.';
const resume={summary:'Developer',experience:[{company:'Acme',description:['Worked on Python APIs for 20 users','','Automated endpoint tests','Wrote notes'],additionalEvidence:['Maintained Python API documentation']}],skills:[{category:'Languages',items:[{name:'Python'}]}],sections:[{key:'summary'},{key:'experience'},{key:'skills'}],personalInfo:{email:'private@example.org'},importedText:'PRIVATE PDF'};
const mock=(decide,verify)=>async(system,payload)=>{
 assert.ok(!JSON.stringify(payload).includes('private@example.org'));
 assert.ok(!JSON.stringify(payload).includes('PRIVATE PDF'));
 if(payload.points)return {decisions:payload.points.map(p=>decide(p)||{id:p.id,action:'keep',options:[],reason:'Original is clear',jdQuote:''})};
 return {verdicts:payload.proposals.map(p=>({id:p.id,approved:verify?verify(p):true,impact:'high',reason:'Material improvement grounded in source'}))};
};
const modify=(p,options)=>({id:p.id,action:'modify',options,reason:'Clarifies technical work',jdQuote:'Develop REST APIs'});
test('two alternatives, blank raw index, kept points and removal are distinct decisions',async()=>{
 const r=await createRecommendations(resume,jd,mock(p=>p.source.startsWith('Worked on')?modify(p,['Developed Python APIs supporting 20 users','Supported 20 users through Python API development']):p.source==='Wrote notes'?{id:p.id,action:'remove',options:[],reason:'Low relevance',jdQuote:''}:null));
 assert.equal(r.reviewVersion,3);assert.equal(r.reviewedPointCount,5);
 const bullet=r.items.find(p=>p.bulletIndex===0);
 assert.equal(bullet.options.length,2);assert.equal(bullet.action,'modify');
 assert.equal(r.items.find(p=>p.bulletIndex===2).action,'keep');
 assert.equal(r.items.find(p=>p.bulletIndex===3).action,'remove');
 assert.equal(r.changedPointCount,2);
});
test('invalid metrics, repeated options and rejected variants are withheld',async()=>{
 const r=await createRecommendations(resume,jd,mock(p=>p.source.startsWith('Worked on')?modify(p,['Developed Docker APIs for 90 users','Developed Python APIs supporting 20 users','Developed Python APIs supporting 20 users']):null,v=>!v.text.includes('supporting')));
 assert.equal(r.items.find(p=>p.bulletIndex===0).action,'keep');
});
test('add from separate same-entry evidence permits unchanged factual wording',async()=>{
 const r=await createRecommendations(resume,jd,mock(p=>p.kind==='bulletAdd'?{id:p.id,action:'add',options:[p.source],reason:'Useful API documentation',jdQuote:'Develop REST APIs'}:null));
 assert.equal(r.items.find(p=>p.kind==='bulletAdd').options[0].text,'Maintained Python API documentation');
});
test('omitted source decisions retry then fail',async()=>{
 let calls=0;await assert.rejects(createRecommendations(resume,jd,async()=>{calls++;return {decisions:[]};}),/Incomplete/);assert.equal(calls,2);
});
test('all bullets cannot be recommended for removal in one entry',async()=>{
 const r=await createRecommendations(resume,jd,mock(p=>p.kind==='bullet'?{id:p.id,action:'remove',options:[],reason:'Low relevance',jdQuote:''}:null));
 assert.ok(r.items.some(p=>p.kind==='bullet'&&p.action==='keep'));
});

test('33-point review uses two compact phase requests on separate preferred models',async()=>{
 const data={summary:'Developer',experience:[{description:Array.from({length:15},(_,i)=>'Implemented component '+i)}],skills:[{category:'Tools',items:Array.from({length:17},(_,i)=>({name:'Tool '+i}))}]};
 const calls=[];
 const r=await createRecommendations(data,jd,async(system,payload,tokens,config)=>{
  calls.push({payload,tokens,config});
  if(payload.points)return {decisions:payload.points.map(p=>p.id==='P2'?modify(p,['Developed component 0']):{id:p.id,action:'keep',options:[],reason:'Keep'})};
  return {verdicts:payload.proposals.map(p=>({id:p.id,approved:true,impact:'high',reason:'Useful'}))};
 });
 assert.equal(r.reviewedPointCount,33);
 assert.equal(calls.length,2);
 assert.equal(calls[0].payload.candidateEvidence.length,0);
 assert.equal(calls[0].config.preferBackup,false);
 assert.equal(calls[1].config.preferBackup,true);
 assert.ok(calls[0].config.jsonSchema);
});
test('provider 429 does not trigger schema retries',async()=>{
 let calls=0;
 const error=Object.assign(new Error('rate limit'),{response:{status:429}});
 await assert.rejects(createRecommendations(resume,jd,async()=>{calls++;throw error;}),e=>e===error);
 assert.equal(calls,1);
});
test('malformed JSON can be repaired once',async()=>{
 let calls=0;
 const valid=mock(()=>null);
 const r=await createRecommendations(resume,jd,async(...args)=>{if(++calls===1)throw new SyntaxError('invalid JSON');return valid(...args);});
 assert.equal(r.reviewedPointCount,5);assert.equal(calls,2);
});
