const test = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
process.env.GROQ_API_KEY = 'test-only';
const { quickResume } = require('../controllers/ai-controller');
const jobDescription = 'Acme needs an Engineer. Java and SQL required. Train staff.';
const body = { jobDescription, context: 'Developer', points: [{ id: 'p1', text: 'Built 3 APIs' }] };
async function run(user, values = body) {
  const res = {
    code: 200,
    status(code) {
      this.code = code;
      return this;
    },
    json(result) {
      this.result = result;
    },
  };
  await quickResume({ body: values, user: { _id: user } }, res);
  return res;
}
test('Quick Resume checks job quotes and IDs, preserves numbers and coalesces identical requests per account', async (t) => {
  const supplied = {
    role: 'Engineer',
    company: 'Acme',
    summary: 'API developer',
    edits: [
      { id: 'p2', text: 'Unknown' },
      { id: 'p1', text: 'Delivered 40 APIs' },
      { id: 'p1', text: 'Delivered 3 APIs' },
    ],
    additions: [
      { kind: 'skill', text: 'Java', quote: 'Java and SQL required.' },
      { kind: 'qualification', text: 'Staff training', quote: 'Train staff.' },
      { kind: 'skill', text: 'Python', quote: 'Python required.' },
      { kind: 'skill', text: 'C', quote: 'Acme' },
      { kind: 'skill', text: 'java', quote: 'Java' },
      { kind: 'skill', text: 'Java', quote: 'JavaS' },
    ],
  };
  const mock = t.mock.method(axios, 'post', async () => ({
    data: { choices: [{ message: { content: JSON.stringify(supplied) } }] },
  }));
  const [a, b] = await Promise.all([run('one'), run('one')]);
  assert.equal(a.code, 200);
  assert.deepEqual(a.result, b.result);
  assert.deepEqual(a.result.edits, supplied.edits.slice(-1));
  assert.deepEqual(a.result.additions, supplied.additions.slice(0, 2));
  await run('one');
  assert.equal(mock.mock.callCount(), 1);
  await run('two');
  await run('one', { ...body, context: 'Analyst' });
  assert.equal(mock.mock.callCount(), 3);
});
test('Bad inputs and oversized prompts do not reach Groq', async (t) => {
  const mock = t.mock.method(axios, 'post', async () => {
    throw Error();
  });
  assert.equal((await run('invalid', { ...body, points: [...body.points, ...body.points] })).code, 400);
  assert.equal((await run('invalid', { ...body, jobDescription: 'abc'.repeat(7000) })).code, 413);
  assert.equal(mock.mock.callCount(), 0);
});
test('Provider rejection triggers local fallback without a second request', async (t) => {
  const mock = t.mock.method(axios, 'post', async () => {
    throw { response: { status: 400, data: { error: { code: 'json_validate_failed' } } } };
  });
  assert.equal((await run('rejected')).code, 503);
  assert.equal(mock.mock.callCount(), 1);
});
test('Summary numbers must come from candidate evidence with original units', async (t) => {
  const values = {
    ...body,
    jobDescription: 'Join 100,000 professionals. Optimize performance.',
    context: 'Solved 150+ coding problems',
    points: [{ id: 'p1', text: 'Reduced latency by 22%' }],
  };
  for (const [i, summary] of [
    'Solved 150+ coding problems and reduced latency by 22%.',
    'Helped 100,000 professionals.',
    'Reduced latency by 22ms.',
    'Bilingual software developer.',
  ].entries()) {
    const mock = t.mock.method(axios, 'post', async () => ({
      data: {
        choices: [
          {
            message: {
              content: JSON.stringify({ role: '', company: '', summary, edits: [], additions: [] }),
            },
          },
        ],
      },
    }));
    const res = await run('metrics-' + i, values);
    assert.equal(res.result.summary, i === 0 ? summary : '');
    mock.mock.restore();
  }
});
test('Reject changed measures and reversed outcomes, retain grounded bullet rewrites',async t=>{
 const input={...body,points:[
  {id:'p1',origin:'Project — Search',text:'Reduced latency by 35%'},
  {id:'p2',origin:'Experience',text:'Supported 25 users'},
  {id:'p3',origin:'Experience',text:'Reduced latency by 15 ms through caching'}
 ]};
 const edits=[{id:'p1',text:'Increased latency by 35%'},{id:'p2',text:'Saved 25 hours'},{id:'p3',text:'Cut latency by 15 ms through caching'}];
 const result={role:'',company:'',summary:'',edits,additions:[]};
 t.mock.method(axios,'post',async()=>({data:{choices:[{message:{content:JSON.stringify(result)}}]}}));
 assert.deepEqual((await run('quality',input)).result.edits,[edits[2]]);
 assert.equal((await run('invalid-label',{...input,points:[{...input.points[0],origin:'z'.repeat(121)}]})).code,400);
});
test('Single-call routing chooses the primary for six or more points, then reuses identical results', async t=>{
  const models=[];
  const response={role:'',company:'',summary:'',edits:[],additions:[]};
  t.mock.method(axios,'post',async (_,payload)=>{
    models.push(payload.model);
    return {data:{choices:[{message:{content:JSON.stringify(response)}}]}};
  });
  const complex={...body,points:Array.from({length:6},(_,i)=>({id:'p'+i,text:'Developed component '+i}))};
  await run('route-test',body);
  await run('route-test',complex);
  await run('route-test',complex);
  assert.deepEqual(models,['openai/gpt-oss-20b','openai/gpt-oss-120b']);
});
test('Quick Resume rejects swapped outcomes, reversed trends and cross-metric summaries', async t=>{
  const input={...body,points:[
    {id:'p0',text:'Increased revenue by 22%'},
    {id:'p1',text:'Reduced latency by 35%'},
    {id:'p2',text:'Reduced response time from 40 ms to 20 ms'}
  ]};
  const edits=[
    {id:'p0',text:'Reduced revenue by 22%'},
    {id:'p1',text:'Reduced costs by 35%'},
    {id:'p2',text:'Reduced response time from 20 ms to 40 ms'}
  ];
  const result={role:'',company:'',summary:'Increased revenue by 35% and reduced latency by 22%.',edits,additions:[]};
  t.mock.method(axios,'post',async()=>({data:{choices:[{message:{content:JSON.stringify(result)}}]}}));
  const res=await run('wrong-outcomes',input);
  assert.deepEqual(res.result.edits,[]);
  assert.equal(res.result.summary,'');
  result.summary='Increased revenue by 22% and reduced latency by 35%.';
  assert.equal((await run('correct-outcomes',input)).result.summary,result.summary);
});

test('A metric must describe its own activity even when both bullets belong to one project', async t => {
  const input = {...body, points:[
    {id:'p1',origin:'Project — Support',text:'Compared ChatGPT and Claude on 40 support requests and tracked factual accuracy.'},
    {id:'p2',origin:'Project — Support',text:'Built a reusable prompt framework for refund and order status questions.'},
    {id:'p3',text:'Reduced hallucinations from 12 to 5 cases by requiring citations.'}
  ]};
  const result={role:'',company:'',summary:'',edits:[],additions:[]};
  t.mock.method(axios,'post',async()=>({data:{choices:[{message:{content:JSON.stringify(result)}}]}}));
  for (const [i,summary] of [
    'Built a reusable prompt framework that handled refund and order-status queries for 40 support tickets.',
    'Built a reusable prompt framework for 40 support requests.',
    'Reduced hallucinations from 5 to 12 cases.',
    'Reduced hallucinations from 12 to 5 cases by requiring citations. Compared ChatGPT and Claude on 40 support requests.'
  ].entries()) {
    result.summary=summary;
    assert.equal((await run('separate-activity-'+i,input)).result.summary,i===3 ? summary : '');
  }
});

test('Reject ungrounded qualitative outcomes in both fields, retaining supported edits in one call', async t => {
  const input={...body, points:[{id:'p1',text:'Built a sales dashboard in Python.'}]};
  let response;
  const calls=[];
  t.mock.method(axios,'post',async (_,payload)=>{
    calls.push(payload);
    return {data:{choices:[{message:{content:JSON.stringify(response)}}]}};
  });
  for (const [i,suffix] of [' that eliminated escalations across the company',' and won a national award',
    ' and increased customer retention',' that automated weekly reporting for enterprise clients',''].entries()) {
    const text='Created a sales dashboard in Python'+suffix+'.';
    response={role:'',company:'',summary:text,edits:[{id:'p1',text}],additions:[]};
    const {result}=await run('impact-'+i,input);
    assert.equal(result.summary,suffix?'':text);
    assert.equal(result.edits.length,suffix?0:1);
  }
  assert.equal(calls.length,5);
  assert.ok(calls.every(call=>call.max_completion_tokens===1125));
});
