import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,recommendations,initialDemo,demoReducer,sampleResume} from '../src/landing/sampleDemo.js';

test('sample starts with original resume and chooses either replacement',()=>{
  const original=initialDemo();
  assert.deepEqual(sampleResume(original).bullets,sample.bullets);
  const next=demoReducer(original,{type:'apply',id:'project',option:1});
  assert.equal(sampleResume(next).bullets[0],recommendations[0].options[1].text);
  assert.equal(sampleResume(next).bullets[1],sample.bullets[1]);
  assert.deepEqual(sampleResume(original).bullets,sample.bullets);
});
test('skipping leaves source intact and remove only deletes redundant point',()=>{
  let s=demoReducer(initialDemo(),{type:'skip',id:'summary'});
  s=demoReducer(s,{type:'apply',id:'redundant'});
  assert.equal(sampleResume(s).summary,sample.summary);
  assert.deepEqual(sampleResume(s).bullets,sample.bullets.slice(0,2));
  assert.deepEqual(sampleResume(demoReducer(s,{type:'undo'})).bullets,sample.bullets);
});
test('undo restores original and reset clears all actions',()=>{
  let s=demoReducer(initialDemo(),{type:'apply',id:'summary',option:0});
  s=demoReducer(s,{type:'apply',id:'project',option:0});
  const undo=demoReducer(s,{type:'undo'});
  assert.equal(sampleResume(undo).bullets[0],sample.bullets[0]);
  assert.notEqual(sampleResume(undo).summary,sample.summary);
  assert.deepEqual(demoReducer(s,{type:'reset'}),initialDemo());
});
test('invalid selections and repeat actions cannot modify the sample',()=>{
  const initial=initialDemo();
  assert.equal(demoReducer(initial,{type:'apply',id:'project',option:3}),initial);
  const s=demoReducer(initial,{type:'skip',id:'project'});
  assert.equal(demoReducer(s,{type:'apply',id:'project',option:0}),s);
});
