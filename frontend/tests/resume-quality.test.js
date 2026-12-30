import test from 'node:test';
import assert from 'node:assert/strict';
import { quickPlan, assembleQuick } from '../src/utils/quickResume.js';
import { exportIssues, supportedRewrite } from '../src/utils/resumeQuality.js';

const source = {
  personalInfo:{name:'Sample Candidate', email:'student@example.invalid'},
  education:[{institution:'Example University', degree:'BA'}],
  skills:[{category:'Analysis',items:['SQL','Python','SQL']}],
  projects:[{name:'Store performance',description:['I built SQL dashboards.','Built SQL dashboards.','Analyzed returns in Python.']}],
  sections:[{key:'skills',title:'Skills'},{key:'skills',title:'Duplicate'},{key:'education',title:'Education'}]
};
test('Instant draft repairs missing project section, deduplicates, and never assigns a target job title',()=>{
  const before=structuredClone(source);
  const plan=quickPlan(source,'Senior analyst required. Build SQL dashboards and use Python and Tableau.');
  const draft=assembleQuick(source,plan,new Set());
  assert.deepEqual(source,before);
  assert.deepEqual(draft.sections.map(s=>s.key),['personalDetails','summary','projects','education','skills']);
  assert.equal(draft.projects[0].description.length,2);
  assert.deepEqual(draft.skills[0].items,['SQL','Python']);
  assert.match(draft.summary,/Store performance/);
  assert.doesNotMatch(draft.summary,/Senior|Tableau/);
  assert.deepEqual(exportIssues(draft),[]);
  assert.deepEqual(assembleQuick(source,plan,new Set(),false),before);
});
test('No evidence for a rewrite avoids a Groq request',()=>{
  assert.equal(quickPlan({skills:source.skills},'Use SQL to analyze financial reports.').localOnly,true);
});
test('A suggested skill cannot sneak into a rewrite and a proven tool cannot disappear',()=>{
  const plan=quickPlan(source,'Build SQL dashboards with Python and Tableau.',{
    edits:[{id:'p0',text:'Built SQL dashboards with Tableau.'},{id:'p2',text:'Analyzed returns.'}],
    summary:'Results-driven professional with a proven track record in SQL dashboards and Python.'
  });
  assert.deepEqual(plan.changes.map(c=>c.text),['Tableau']);
  assert.ok(plan.request.points.every(p=>p.origin==='Project — Store performance'));
  assert.ok(!JSON.stringify(plan.request).includes('student@example.invalid'));
  assert.ok(supportedRewrite('Reduced query latency by 35% using Redis.','Used Redis to reduce query latency by 35%.'));
  assert.ok(!supportedRewrite('Reduced query latency by 75% using Redis.','Used Redis to reduce query latency by 35%.'));
});
test('Contact checks protect a saved draft with missing details',()=>{
  assert.deepEqual(exportIssues({personalInfo:{name:'Your Name'},sections:[]}),['your name','an email or phone number','resume content']);
  assert.deepEqual(exportIssues({...source,personalInfo:{firstName:'Sam',phone:'+91 1234567890'}}),[]);
});
test('Local ranking responds to different jobs and keeps customer-facing work distinct from technical work',()=>{
  const data={...source,experience:[{position:'Analyst',description:['Provided customer support','Built SQL dashboards']}]};
  const first=job=>assembleQuick(data,quickPlan(data,job),new Set()).experience[0].description[0];
  assert.equal(first('Support customers and provide customer service.'),'Provided customer support');
  assert.equal(first('Develop SQL dashboards for financial analysis.'),'Built SQL dashboards');
});
test('Imported project bullets are labelled as projects while preserving their original edit mapping',()=>{
  const imported={experience:[{position:'Generative AI Projects Search – Assistant Python, Redis',description:['Built Python search tools']}]};
  const plan=quickPlan(imported,'Develop a Python search service for documents.',{edits:[{id:'p0',text:'Developed Python search tools'}]});
  assert.equal(plan.request.points[0].origin,'Project');
  const draft=assembleQuick(imported,plan,new Set(plan.changes.map(c=>c.id)));
  assert.equal(draft.projects[0].description[0],'Developed Python search tools');
});
