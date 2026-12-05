import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTailoredDraft} from '../src/utils/tailoredDraft.js';
const id=()=> 'generated-id';
const base={summary:'Developer',experience:[{company:'Acme',description:['Built APIs','Wrote docs','Old duplicate']}],skills:[{category:'Languages',items:[{name:'Python'}]}],education:[{degree:'B.Tech'}],personalInfo:{firstName:'Sample'},sections:[{key:'summary'},{key:'experience'},{key:'skills'},{key:'education'}],importedText:'original private metadata'};
const decision=(reviewId,action,original,text)=>({reviewId,action,original,text,qualityStatus:action==='keep'?'reviewed':'verified'});
function plan(){
 return {success:true,reviewVersion:2,quality:{sourcePointCount:5,verifiedChanges:3},reviewedPointCount:5,reviewedBulletCount:3,reviewedTextSectionCount:1,reviewedSkillCount:1,changedBulletCount:3,
 sectionReviews:[{sectionKey:'summary',...decision('P1','modify','Developer','Backend API developer')}],
 bulletActions:[{sectionKey:'experience',itemIndex:0,bullets:[{bulletIndex:0,...decision('P2','modify','Built APIs','Developed backend APIs')},{bulletIndex:1,...decision('P3','keep','Wrote docs','')},{bulletIndex:2,...decision('P4','remove','Old duplicate','')}],additions:[]}],
 skillActions:[{categoryIndex:0,skillIndex:0,...decision('P5','keep','Python','')}],skillAdditions:[]};
}
test('one-click draft applies every verified decision without altering original or protected fields',()=>{
 const snapshot=structuredClone(base);
 const r=buildTailoredDraft(base,plan(),id);
 assert.equal(r.appliedCount,3);
 assert.equal(r.resumeData.summary,'Backend API developer');
 assert.deepEqual(r.resumeData.experience[0].description,['Developed backend APIs','Wrote docs']);
 assert.deepEqual(r.resumeData.education,base.education);
 assert.deepEqual(r.resumeData.personalInfo,base.personalInfo);
 assert.deepEqual(r.resumeData.sections,base.sections);
 assert.equal(r.resumeData.importedText,base.importedText);
 assert.deepEqual(base,snapshot);
});
test('bad plan fails atomically rather than creating a partial draft',()=>{
 const p=plan();p.bulletActions[0].bullets[0].original='Incorrect';
 const snapshot=structuredClone(base);
 assert.throws(()=>buildTailoredDraft(base,p,id),/safely assemble/);
 assert.deepEqual(base,snapshot);
});
test('legacy or unverified changes cannot be auto-applied',()=>{
 const p=plan();p.reviewVersion=1;assert.throws(()=>buildTailoredDraft(base,p,id),/Python/);
 const p2=plan();p2.sectionReviews[0].qualityStatus='pending';assert.throws(()=>buildTailoredDraft(base,p2,id),/unverified/);
});
test('duplicate ids or missing review coverage are rejected',()=>{
 const p=plan();p.bulletActions[0].bullets[1].reviewId='P2';assert.throws(()=>buildTailoredDraft(base,p,id),/duplicate/);
 const q=plan();q.reviewedPointCount=6;assert.throws(()=>buildTailoredDraft(base,q,id),/coverage/);
});
test('verified additions included in finished draft',()=>{
 const source=structuredClone(base);source.experience[0].additionalEvidence=['Tested Python scripts'];
 const p=plan();p.bulletActions[0].additions=[{text:'Tested Python scripts',source:'Tested Python scripts',verificationReason:'Grounded in extra evidence'}];
 p.quality.verifiedChanges++;p.changedBulletCount++;
 const r=buildTailoredDraft(source,p,id);
 assert.equal(r.appliedCount,4);
 assert.deepEqual(r.resumeData.experience[0].description,['Developed backend APIs','Wrote docs','Tested Python scripts']);
});

test('matching AI totals do not hide an omitted original point',()=>{
 const p=plan();p.bulletActions[0].bullets.splice(1,1);p.reviewedBulletCount--;p.reviewedPointCount--;p.quality.sourcePointCount--;
 assert.throws(()=>buildTailoredDraft(base,p,id),/coverage/);
});
test('keep decisions must identify exact original source',()=>{
 const p=plan();p.bulletActions[0].bullets[1].original='Different point';
 assert.throws(()=>buildTailoredDraft(base,p,id),/source decision/);
});
test('new bullet must have exact evidence in that entry',()=>{
 const p=plan();p.bulletActions[0].additions=[{text:'Tested Python scripts',source:'Tested Python scripts',verificationReason:'Claimed verification'}];p.quality.verifiedChanges++;p.changedBulletCount++;
 assert.throws(()=>buildTailoredDraft(base,p,id),/Unverified new point/);
});
test('skill addition cannot cite an invented source',()=>{
 const p=plan();p.skillAdditions=[{name:'Docker',category:'Tools',evidence:'Used Docker',verificationReason:'Claimed verification'}];p.quality.verifiedChanges++;p.changedBulletCount++;
 assert.throws(()=>buildTailoredDraft(base,p,id),/Unverified new skill/);
});
