const test=require('node:test');
const assert=require('node:assert/strict');
const {createCompatibilityDraft}=require('../utils/draftCompat');
const jd='Python backend developer with REST APIs and Docker skills.';
const resume={summary:'Developer',experience:[{company:'Acme',description:['Built Python APIs for 20 users','','Tested endpoints']}],skills:[{category:'Languages',items:[{name:'Python'}]}],sections:[{key:'summary'},{key:'experience'},{key:'skills'}],personalInfo:{email:'private@example.org'},importedText:'PRIVATE PDF'};
function mock(change){
 return async(system,payload)=>{
  assert.ok(!JSON.stringify(payload).includes('private@example.org'));
  assert.ok(!JSON.stringify(payload).includes('PRIVATE PDF'));
  if(payload.points)return {decisions:payload.points.map(p=>change(p)||{id:p.id,action:'keep',reason:'Useful evidence'})};
  return {verdicts:payload.proposals.map(p=>({id:p.id,approved:true,reason:'Preserves facts'}))};
 };
}
test('one-click compatibility plan covers original raw indexes and validates rewrites',async()=>{
 const result=await createCompatibilityDraft(resume,jd,mock(p=>p.source==='Built Python APIs for 20 users'?{id:p.id,action:'modify',text:'Developed Python APIs supporting 20 users',reason:'Clarifies responsibility'}:null));
 assert.equal(result.reviewVersion,2);assert.equal(result.engine,'javascript-compat');
 assert.equal(result.reviewedPointCount,4);assert.equal(result.changedBulletCount,1);
 assert.deepEqual(result.bulletActions[0].bullets.map(b=>b.bulletIndex),[0,2]);
 assert.equal(result.bulletActions[0].bullets[0].qualityStatus,'verified');
});
test('unsupported numbers and skill rewrites are withheld',async()=>{
 const result=await createCompatibilityDraft(resume,jd,mock(p=>p.kind==='bullet'||p.kind==='skill'?{id:p.id,action:'modify',text:p.kind==='skill'?'Docker':'Developed Docker APIs for 900 users',reason:'Matches JD'}:null));
 assert.equal(result.changedBulletCount,0);
});
test('incomplete AI output is rejected, not applied',async()=>{
 await assert.rejects(createCompatibilityDraft(resume,jd,async()=>({decisions:[]})),/Incomplete/);
});
test('second quality pass rejects unsupported claims',async()=>{
 const base=mock(p=>p.source==='Tested endpoints'?{id:p.id,action:'modify',text:'Tested Docker endpoints',reason:'Target requirement'}:null);
 const result=await createCompatibilityDraft(resume,jd,async(s,p)=>p.points?base(s,p):{verdicts:p.proposals.map(v=>({id:v.id,approved:false,reason:'Docker not evidenced'}))});
 assert.equal(result.changedBulletCount,0);
});
