const test=require('node:test');
const assert=require('node:assert/strict');
const {expandDraftRows,groupProposals,rankVerifiedOptions}=require('../utils/reviewEfficiency');
const {createReviewCache}=require('../utils/reviewCache');
const {createRecommendations}=require('../utils/recommendations');

test('sparse keep manifest still requires every ID exactly once',()=>{
 const row={id:'P2',action:'modify',options:['Better wording'],reason:'Clarity',jdQuote:''};
 const result=expandDraftRows({keptIds:['P1'],decisions:[row]},['P1','P2']);
 assert.equal(result.get('P1').action,'keep');
 assert.equal(result.get('P2'),row);
 assert.throws(()=>expandDraftRows({keptIds:['P1'],decisions:[]},['P1','P2']),/Incomplete/);
 assert.throws(()=>expandDraftRows({keptIds:['P1'],decisions:[{...row,id:'P1'}]},['P1','P2']),/Invalid/);
 assert.throws(()=>expandDraftRows({keptIds:['P1','P2'],decisions:[row]},['P1','P2']),/Incomplete/);
});
test('verified variants stay together and high impact goes first',()=>{
 const rows=[{id:'1',sourceId:'a'},{id:'2',sourceId:'b'},{id:'3',sourceId:'a'}];
 assert.deepEqual(groupProposals(rows,2).map(x=>x.map(p=>p.id)),[['1','3'],['2']]);
 const verdicts=new Map([['1',{approved:true,impact:'medium'}],['3',{approved:true,impact:'high'}]]);
 assert.deepEqual(rankVerifiedOptions([rows[0],rows[2]],verdicts).map(x=>x.id),['3','1']);
});
test('all-kept sparse review needs one call and returns the complete frontend contract',async()=>{
 let calls=0;
 const data={summary:'Built Python services',experience:[{description:['Maintained API documentation']}]};
 const result=await createRecommendations(data,'Python engineer with API documentation experience',async(_system,payload)=>{
  calls++;
  return {keptIds:payload.points.map(p=>p.id),decisions:[]};
 });
 assert.equal(calls,1);assert.equal(result.reviewedPointCount,2);
 assert.equal(result.changedPointCount,0);assert.ok(result.items.every(p=>p.action==='keep'));
});
test('same-account identical review coalesces and reuses results; other account, changed JD and expiry are isolated',async()=>{
 let now=0,calls=0;
 const cache=createReviewCache({now:()=>now,ttlMs:100,maxEntries:3});
 const run=(user,jd='job')=>cache.run(user,'recommendations',{summary:'Developer'},jd,async()=>{calls++;return {success:true,items:[{text:'result'}]};});
 const [a,b]=await Promise.all([run('user1'),run('user1')]);
 assert.equal(calls,1);assert.deepEqual(a,b);
 a.items[0].text='modified';
 assert.equal((await run('user1')).items[0].text,'result');
 await run('user2');await run('user1','different');
 assert.equal(calls,3);
 now=101;await run('user1');assert.equal(calls,4);
});
test('failed reviews are not cached and anonymous callers do not share results',async()=>{
 let calls=0;const cache=createReviewCache();
 const fail=()=>cache.run('u','review',{},'jd',async()=>{calls++;throw Error('rate limit');});
 await assert.rejects(fail());await assert.rejects(fail());assert.equal(calls,2);
 await cache.run(null,'review',{},'jd',async()=>{calls++;return {success:true};});
 await cache.run(null,'review',{},'jd',async()=>{calls++;return {success:true};});
 assert.equal(calls,4);
});
