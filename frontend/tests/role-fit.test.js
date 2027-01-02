import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeJob,quickPlan} from '../src/utils/quickResume.js';
import {matchCounts} from '../src/utils/roleFocus.js';
import {keepGuest,guestDraft,discardGuest,linkGuestJob,takeGuestJob} from '../src/utils/guestTransfer.js';

test('Recognize explicit terms across twelve types of work',()=>{
  const failures=[];
  for(const group of [
    'Prompt engineering|Generative AI|LLMs|Python|Gemini',
    'LangChain|LangGraph|RAG|OpenAI API|ChromaDB',
    'LLM evaluation|Prompt frameworks|Claude|ChatGPT|Few-shot prompting',
    'Java|Spring Boot|PostgreSQL|Redis|Docker',
    'React|TypeScript|CSS|HTML|Redux',
    'SQL|Excel|Power BI|Tableau|Pandas',
    'AWS|Kubernetes|Terraform|CI/CD|Jenkins',
    'Flutter|Dart|Swift|Kotlin|Firebase',
    'Figma|Jira|Product discovery|A/B testing|User research',
    'SEO|Google Analytics|HubSpot|Google Ads|Copywriting',
    'Excel|SAP|Tally|GST|Financial modelling',
    'Salesforce|Zendesk|Freshdesk|Intercom|Ticket triage'
  ]){
    const terms=group.split('|');
    const {match}=analyzeJob(terms.slice(0,3).join(', '),'Required skills: '+terms.join(', ')+'.');
    terms.forEach((term,i)=>{if(!(i<3?match.mentioned:match.notFound).includes(term))failures.push(term)});
  }
  assert.deepEqual(failures,[]);
});
test('Alternatives count once and waived requirements stay separate',()=>{
  const {match}=analyzeJob('Gemini, Claude, JavaScript','JavaScript required, Java not required. Use ChatGPT, Claude or Gemini.');
  assert.deepEqual(matchCounts(match),{found:2,total:2});
  assert.deepEqual(match.notFound,[]);
});
test('Related evidence remains unconfirmed',()=>{
  const text='Evaluated model outputs against a labeled test set for accuracy.';
  const {match}=analyzeJob(text,'LLM evaluation required.');
  assert.deepEqual(match.related,[{term:'LLM evaluation',text}]);
  assert.ok(!match.mentioned.includes('LLM evaluation'));
});
test('Bounded excerpt keeps a central responsibility',()=>{
  const plan=quickPlan({},'a '.repeat(6000)+'. Build support workflows in Zendesk. '+'b '.repeat(6000));
  assert.match(plan.request.jobDescription,/Build support workflows/);
  assert.ok(plan.request.jobDescription.length<=11000);
});
test('Discard, expiry, target binding and one-time handoff',t=>{
  keepGuest('sample','posting');
  discardGuest();
  assert.equal(guestDraft(),undefined);
  keepGuest('sample','posting');
  const now=Date.now();
  t.mock.method(Date,'now',()=>now+600001);
  assert.equal(guestDraft(),undefined);
  linkGuestJob('one','posting');
  assert.equal(takeGuestJob('two'),'');
  assert.equal(takeGuestJob('one'),'posting');
  assert.equal(takeGuestJob('one'),'');
});
test('Repeated alternative lists do not double count and lowercase mandatory terms survive',()=>{
  const {match}=analyzeJob('react','react or angular and sql required. React or Angular.');
  assert.deepEqual(matchCounts(match),{found:1,total:2});
  assert.deepEqual(match.notFound,['SQL']);
});
