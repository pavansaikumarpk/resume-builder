const test=require('node:test');
const assert=require('node:assert/strict');
const {createRecommendations}=require('../utils/recommendations');
const {jobText,additionTargets,collectAdditions}=require('../utils/jdExpansion');
const base={summary:'Electronics engineering graduate',experience:[{company:'Research organization',position:'Intern',description:[]}],projects:[{name:'Backend project',description:['Developed Python APIs']}],skills:[{category:'Languages',items:[{name:'Python'}]}]};
const jd='Backend internship. Develop REST APIs, write unit tests, use Docker. Enrolled in University. Equal Opportunity Employer (EEO) - race, color, religion.';
test('JD first adds new skill and bullet to an empty internship, independent of original point rewrites',async()=>{
 const result=await createRecommendations(base,jd,async(_system,payload)=>{
  assert.ok(!payload.jobDescription.includes('race, color'));
  assert.ok(payload.additionTargets.some(t=>t.itemTitle==='Research organization'&&!t.pointIds.length));
  return {keptIds:payload.points.map(p=>p.id),decisions:[],impactIdeas:[],requirements:[{quote:'use Docker',status:'not_shown',evidenceIds:[]}],additions:[
   {targetId:'skills',options:['Docker'],category:'Tools',reason:'Required tool',jdQuote:'use Docker'},
   {targetId:payload.additionTargets.find(t=>t.itemTitle==='Research organization').id,options:['Wrote unit tests to validate application functionality and identify regressions.'],category:'',reason:'Matches testing responsibility',jdQuote:'write unit tests'}
  ]};
 });
 assert.equal(result.reviewedPointCount,3);assert.equal(result.changedPointCount,2);
 assert.equal(result.items.filter(p=>p.action==='add').length,2);
 assert.ok(result.items.filter(p=>p.action==='add').every(p=>p.qualityStatus==='needs_confirmation'&&p.options.every(o=>o.requiresConfirmation)));
 assert.ok(result.jobReview.notices.some(n=>n.kind==='eligibility'&&n.message.includes('graduate')));
 assert.ok(result.jobReview.notices.some(n=>n.message.includes('no achievement bullets')));
 assert.equal(result.jobReview.requirements[0].status,'not_shown');
 assert.equal(base.experience[0].description.length,0);
});
test('reject unknown targets, duplicate skills, invented JD quotations and eligibility laundering',()=>{
 const points=[{kind:'skill',source:'Python'}],targets=additionTargets(base,points);
 const common={targetId:'skills',options:['Docker'],category:'Tools',reason:'Match',jdQuote:'use Docker'};
 const rows=[{...common,targetId:'unknown'},{...common,options:['Python']},{...common,jdQuote:'Invented requirement'},{...common,options:['University enrollment'],jdQuote:'Enrolled in University'},{...common}];
 assert.deepEqual(collectAdditions(rows,targets,points,jobText(jd)).map(x=>x.options[0].text),['Docker']);
});
test('missing JD requirements without additions trigger a bounded gap pass',async()=>{
 let calls=0;
 const r=await createRecommendations(base,jd,async(_system,payload)=>{
  calls++;
  if(payload.points)return {keptIds:payload.points.map(p=>p.id),decisions:[],impactIdeas:[],requirements:[{quote:'use Docker',status:'not_shown',evidenceIds:[]}],additions:[]};
  return {additions:[{targetId:'skills',options:['Docker'],category:'Tools',reason:'Required tool',jdQuote:'use Docker'}]};
 });
 assert.equal(calls,2);assert.equal(r.jobReview.additionCount,1);
});
test('sparse student-only JD does not invent student status or job skills',async()=>{
 const r=await createRecommendations(base,'College interns are university students. Education Required: Enrolled in University. Equal Opportunity Employer (EEO) - protected veteran.',async(_system,payload)=>({keptIds:payload.points.map(p=>p.id),decisions:[],impactIdeas:[],requirements:[{quote:'Enrolled in University',status:'confirm',evidenceIds:[]}],additions:[{targetId:'skills',options:['University enrollment'],category:'Other',reason:'Eligibility',jdQuote:'Enrolled in University'}]}));
 assert.equal(r.jobReview.additionCount,0);assert.equal(r.jobReview.qualityAdditionCount,1);assert.ok(r.jobReview.notices.some(n=>n.kind==='eligibility'));assert.equal(r.items.find(p=>p.basis==='quality').options[0].requiresConfirmation,true);
});

test('all-kept modern model output still identifies explicit missing technical keywords and provides usable additions if gap model fails',async()=>{
 let calls=0;
 const data={summary:'Backend developer',experience:[{company:'Company',description:['Built Python services']}],skills:[{category:'Languages',items:[{name:'Python'}]}]};
 const result=await createRecommendations(data,'Backend engineer with Python, Docker and Kubernetes.',async(_system,payload)=>{
  calls++;
  if(!payload.points)throw Error('Temporary provider error');
  return {keptIds:payload.points.map(p=>p.id),decisions:[],impactIdeas:[],requirements:[],additions:[]};
 });
 assert.equal(calls,2);assert.equal(result.jobReview.gapReviewIncomplete,true);
 assert.deepEqual(result.items.filter(p=>p.kind==='skillAdd').map(p=>p.options[0].text),['Docker','Kubernetes']);
 assert.ok(result.items.filter(p=>p.action==='add').every(p=>p.qualityStatus==='needs_confirmation'));
});
