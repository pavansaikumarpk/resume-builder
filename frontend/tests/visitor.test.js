import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { review } from '../src/landing/guestReview.js';
import { recordStep } from '../src/utils/funnel.js';
test('Only ordered steps count once per tab and day, with a fixed channel and no raw parameters', () => {
  let val = null;
  const events = [];
  const storage = { getItem: () => val, setItem: (_, value) => (val = value) };
  for (const step of [
    'download',
    'visit',
    'visit',
    'download',
    'signup',
    'signup',
    'download',
    'download',
  ])
    recordStep(step, (event) => events.push(event), storage, '?utm_source=instagram&private=hidden', 1);
  assert.deepEqual(events, [
    'funnel_instagram_visit',
    'funnel_instagram_signup',
    'funnel_instagram_download',
  ]);
  assert.ok(!val.includes('hidden'));
  recordStep('visit', (event) => events.push(event), storage, '?utm_source=private', 86400001);
  assert.equal(events.at(-1), 'funnel_direct_visit');
});
test('Guest checklist covers general job responsibilities without treating them as technical terms', () => {
  const result = review(
    'name@example.com Marketing staff\nOrganised faculty meetings for the annual festival.',
    'Organised faculty meetings. Manage vendor requests and booking payments.',
  );
  assert.equal(result.total, 0);
  assert.match(result.evidence[0], /faculty meetings/);
  assert.match(result.gaps[0], /vendor requests/);
  assert.ok(!result.notes.includes('@'));
});
test('Sitemap links resolve to distinct static documents with matching canonical URLs', () => {
  const read = (file) => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
  const names = [
    ...read('sitemap.xml').matchAll(/<loc>https:\/\/haveresume\.com\/([^<]+\.html)<\/loc>/g),
  ].map((m) => m[1]);
  assert.ok(names.length >= 7);
  const titles = new Set();
  for (const name of names) {
    const html = read(name);
    assert.ok(html.includes('href="https://haveresume.com/' + name + '"'));
    assert.equal(html.match(/<h1[ >]/g).length, 1);
    titles.add(html.match(/<title>(.+?)<\/title>/)[1]);
  }
  assert.equal(titles.size, names.length);
});

test('Guest check highlights prompt experiments over a generic Python report',()=>{
 const result=review('Prepared weekly reports using Python for the engineering team.\nTested few-shot prompts in Gemini and checked citations.',
 'Prompt Engineering Intern. Design prompts and troubleshoot hallucinations. Experience with ChatGPT, Claude, Gemini, or similar AI tools. Python for the engineering team.');
 assert.match(result.evidence[0],/few-shot/);
 assert.deepEqual(result.notFound,['Prompt engineering']);
 assert.ok(result.mentioned.includes('Gemini'));
});
test('Public campaign links group Twitter and X, and keep Reddit distinct',()=>{
  for (const [source,channel] of [['Twitter','x'],['X','x'],['reddit','reddit']]) {
    const events=[];
    recordStep('visit',event=>events.push(event),{getItem:()=>null,setItem:()=>{}},'?utm_source='+source);
    assert.deepEqual(events,['funnel_'+channel+'_visit']);
  }
});
