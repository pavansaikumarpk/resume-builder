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
test('Model wording cannot push a weaker project or bullet above stronger original evidence',()=>{
  assert.equal(supportedRewrite('Maintained regression tests for Python services','Maintained Python services'),false);
  const projects=[
    {name:'A',description:['Built automated regression tests for Python services','Documented boundary cases for Python services']},
    {name:'B',description:['Maintained regression tests for Python services']}
  ];
  const job='Build automated regression tests for Python services and identify bugs and edge cases.';
  const data={projects};
  const baseline=assembleQuick(data,quickPlan(data,job),new Set());
  const plan=quickPlan(data,job,{edits:[
    {id:'p1',text:'Documented Python services and edge cases'},
    {id:'p2',text:'Maintained Python service regression tests'}
  ]});
  assert.equal(plan.changes.filter(c=>c.kind==='bullet').length,2);
  const result=assembleQuick(data,plan,new Set(plan.changes.map(c=>c.id)));
  assert.deepEqual(result.projects.map(p=>p.name),baseline.projects.map(p=>p.name));
  assert.equal(result.projects[0].description[0],baseline.projects[0].description[0]);
  assert.equal(result.projects[1].description[0],'Maintained Python service regression tests');
});
test('Rejecting the AI summary gives the same profile as instant mode',()=>{
  const jd='Build SQL dashboards and analyze returns using Python.';
  const ai={summary:'Built SQL dashboards and analyzed returns in Python for the store performance project.'};
  const proposal=quickPlan(source,jd,ai);
  assert.ok(proposal.changes.some(c=>c.kind==='summary'));
  assert.deepEqual(assembleQuick(source,proposal,new Set()),assembleQuick(source,quickPlan(source,jd),new Set()));
});
test('PDF checks use only printable content and do not restore hidden or raw imported data',()=>{
  const data={personalInfo:source.personalInfo,certifications:[{name:'Course'}],importedText:'private',sections:[]};
  assert.deepEqual(exportIssues(data),[]);
  data.sections=[{key:'certifications',hidden:true},{key:'importedText',isCustom:true,type:'text'}];
  assert.deepEqual(exportIssues(data),['resume content']);
});
