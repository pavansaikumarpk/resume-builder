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
