import test from 'node:test';
import assert from 'node:assert/strict';
import { quickPlan, assembleQuick, quickTitle } from '../src/utils/quickResume.js';
const jd =
  'JavaScript UI. Java required. Acme wants a Developer to manage clients and build SQL pipelines.';
const original = {
  personalInfo: { firstName: 'Sample', lastName: 'User', email: 'private@example.org' },
  skills: [{ category: 'Frontend', items: [{ name: 'JavaScript' }] }],
  experience: [
    { company: 'A', startDate: '2022', description: ['Wrote documentation', 'Built SQL pipelines'] },
  ],
  projects: [{ name: 'Robot' }, { name: 'SQL' }],
  sections: [{ key: 'skills' }, { key: 'experience' }, { key: 'projects' }],
};
test('Local draft separates Java from JavaScript, reorders content and leaves the source untouched', () => {
  const before = structuredClone(original);
  const plan = quickPlan(original, jd);
  const java = plan.changes.find((c) => c.text === 'Java');
  assert.equal(java.quote, 'Java required.');
  assert.ok(!JSON.stringify(plan.request).includes('private@example.org'));
  const draft = assembleQuick(original, plan, new Set([java.id]));
  assert.equal(draft.skills[0].items[0].name, 'Java');
  assert.equal(draft.projects[0].name, 'SQL');
  assert.equal(draft.experience[0].description[0], 'Built SQL pipelines');
  assert.equal(draft.experience[0].startDate, '2022');
  assert.deepEqual(original, before);
  assert.deepEqual(assembleQuick(original, plan, new Set(), false), original);
});
test('Selected edits map back to original bullets before sorting and optional qualifications are removable', () => {
  const plan = quickPlan(original, jd, {
    role: 'Developer',
    company: 'Acme',
    edits: [{ id: 'p1', text: 'Implemented SQL pipelines' }],
    additions: [{ kind: 'qualification', text: 'Client management', quote: 'manage clients' }],
  });
  const draft = assembleQuick(
    original,
    plan,
    new Set(plan.changes.filter((c) => c.kind !== 'skill').map((c) => c.id)),
  );
  assert.equal(draft.experience[0].description[0], 'Implemented SQL pipelines');
  assert.deepEqual(draft.skills, original.skills);
  assert.equal(draft[draft.sections.at(-1).key], 'Client management');
  assert.equal(quickTitle(draft, plan), 'Sample User - Developer - Acme');
});
test('Long JDs still get full local matching and a bounded provider request', () => {
  const plan = quickPlan(original, 'x '.repeat(6000) + ' Java required. ' + 'y '.repeat(6000));
  assert.ok(plan.shortened);
  assert.ok(plan.changes.some((c) => c.text === 'Java'));
  assert.ok(JSON.stringify(plan.request).length < 18500);
});
test('Waived requirements stay out of the draft while preferred skills remain', () => {
  const plan = quickPlan(
    original,
    'Java is not required. No Docker experience necessary. Python preferred. SQL required.',
    { additions: [{ kind: 'skill', text: 'Java', quote: 'Java' }] },
  );
  assert.deepEqual(
    plan.changes.map((c) => c.text),
    ['Python'],
  );
});
test('Applying to another job reuses additional sections without duplicates', () => {
  const changes = ['Java', 'Staff training', 'Docker', 'Staff training', 'Mentoring'].map(
    (text, id) => ({ text, id, kind: [0, 2].includes(id) ? 'skill' : 'qualification' }),
  );
  const first = assembleQuick(original, { changes }, new Set([0, 1]), false);
  const result = assembleQuick(first, { changes }, new Set([0, 2, 3, 4]), false);
  assert.deepEqual(
    result.skills[0].items.map((i) => i.name),
    ['Java', 'Docker'],
  );
  assert.equal(result.skills.length, 2);
  assert.equal(result.sections.filter((s) => s.isCustom).length, 1);
  assert.equal(result[result.sections.at(-1).key], 'Staff training\nMentoring');
});
test('Engineering roles reward evidence over lists of language alternatives', () => {
  const choice =
    'Proficiency in at least one modern programming language, such as Python, JavaScript, TypeScript, Java, C, C#, C++, Go, Kotlin, Swift, or React.';
  const posting =
    'As a member of ExampleCo software engineering, develop tools. Create unit tests and verifiers. Identify bugs and edge cases. Evaluate model trajectories for accuracy. Provide structured feedback. ' +
    choice +
    ' Payment is made via PayPal.';
  const data = {
    experience: [
      {
        position: 'Intern',
        description: ['Built a React UI', 'Wrote C++ regression tests and input validation'],
      },
    ],
    projects: [
      { name: 'Review', description: ['Implemented humanintheloop review and JSON schema validation'] },
    ],
    skills: original.skills,
  };
  const plan = quickPlan(data, posting, {
    summary: 'Swift expert',
    edits: [{ id: 'p1', text: 'Created Kotlin tests' }],
    additions: [{ kind: 'skill', text: 'Java', quote: choice }],
  });
  assert.deepEqual(plan.match.notFound, []);
  assert.deepEqual(plan.changes, []);
  assert.ok(plan.alternatives[0].matched.includes('C++'));
  assert.match(plan.request.jobDescription, /ExampleCo/);
  assert.doesNotMatch(plan.request.jobDescription, /PayPal/);
  assert.match(plan.request.points[0].text, /regression|validation/);
  assert.match(assembleQuick(data, plan, new Set()).experience[0].description[0], /regression/);
  assert.deepEqual(quickPlan(data, posting + ' Java required.').match.notFound, ['Java']);
});
test('Flattened imports can be repaired or left intact', () => {
  const data = {
    sections: [
      { key: 'experience' },
      ...['a', 'b'].map((key) => ({
        key,
        title: 'Additional Information',
        type: 'text',
        isCustom: true,
      })),
    ],
    a: 'Portfolio',
    b: '150+ coding problems',
    experience: [
      {
        position: 'Example Lab Dec 2024 – Feb 2025 Software Engineering Intern Hyderabad, India',
        description: ['Optimized memoryintensive loops'],
      },
      {
        position: 'Generative AI Projects Reviewer – Review Tool Python, React',
        description: ['Added humanintheloop review'],
      },
      { position: 'Docs – Search Python, Redis', description: [] },
    ],
  };
  const before = structuredClone(data);
  const plan = quickPlan(data, 'Review applications and provide feedback.');
  const draft = assembleQuick(data, plan, new Set());
  assert.equal(draft.experience.length, 1);
  assert.equal(draft.experience[0].company, 'Example Lab');
  assert.equal(draft.projects.length, 2);
  assert.equal(draft.projects[0].description[0], 'Added human-in-the-loop review');
  assert.equal(draft.a, 'Portfolio\n150+ coding problems');
  assert.deepEqual(assembleQuick(data, plan, new Set(), false, false), before);
  assert.deepEqual(data, before);
});
test('Shortening long skill lists keeps language matches and is reversible', () => {
  const items = ['Debugging', ...Array.from({length:30},(_,i)=>'Tool '+i), 'Python'];
  const data = {skills:[{category:'Skills',items}],sections:[{key:'skills'}]};
  const plan = quickPlan(data,'Debugging required. Proficiency in one of Python, Java or Kotlin.');
  const draft = assembleQuick(data,plan,new Set());
  assert.equal(draft.skills[0].items.length,26);
  assert.ok(draft.skills[0].items.includes('Python'));
  assert.deepEqual(assembleQuick(data,plan,new Set(),false,true,false),data);
});

test('Prompt internship prioritizes project evidence and treats model names as alternatives', () => {
  const data = {
    experience:[{position:'Intern',description:['Prepared inventory reports using SQL.']}],
    projects:[{name:'Lead review',description:['Designed few-shot prompts for Gemini.','Reduced hallucinations by requiring citations.']}],
    skills:[{items:['Python','REST APIs','LLMs','GenAI','Prompt design']}]
  };
  const jd = 'Prompt Engineering Intern. Explore prompt frameworks. Test LLM outputs, troubleshoot hallucinations. Strong interest in Generative AI. Experience with ChatGPT, Claude, Gemini, or similar AI tools. Python and APIs are a plus.';
  const initial = quickPlan(data,jd);
  for (const term of ['Gemini','Prompt engineering','Generative AI','LLMs','Python','APIs'])
    assert.ok(initial.match.mentioned.includes(term),term);
  assert.deepEqual(initial.match.notFound.sort(),['LLM evaluation','Prompt frameworks']);
  assert.ok(initial.alternatives[0].matched.includes('Gemini'));
  const refined = initial.refine({additions:[{kind:'skill',text:'Claude',quote:'ChatGPT, Claude, Gemini, or similar AI tools'}]});
  assert.equal(refined.request,initial.request);
  assert.equal(refined.changes.some(c=>c.text==='Claude'),false);
  assert.equal(assembleQuick(data,refined,new Set()).sections.find(s=>['experience','projects'].includes(s.key)).key,'projects');
});

test('Refinement can add a gap without changing the instant draft',()=>{
  const original=quickPlan({},'Develop services with Elixir and Python.');
  const revised=original.refine({additions:[{kind:'skill',text:'Elixir',quote:'Elixir'}]});
  assert.deepEqual(original.match.notFound,['Python']);
  assert.equal(revised.match.total,2);
  assert.equal(original.refine({}).match.total,1);
});
