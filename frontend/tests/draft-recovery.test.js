import test from 'node:test';
import assert from 'node:assert/strict';
import {checkpoint,forgetDraft,readDraft,clearDrafts} from '../src/utils/draftRecovery.js';

test('recovery is scoped and stale acknowledgements cannot remove later edits',()=>{
  const storage = {getItem(k){return this[k]},setItem(k,v){this[k]=v},removeItem(k){delete this[k]}};
  Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true});
  storage.userInfo='{"_id":"one"}';
  const draft=summary=>({resumeData:{sections:[],summary}});
  const old=checkpoint('a',draft('1'));
  checkpoint('a',draft('2'));
  forgetDraft(old);
  assert.deepEqual(readDraft('a').payload,draft('2'));
  assert.equal(readDraft('b'),null);
  storage.userInfo='{"_id":"two"}';
  assert.equal(readDraft('a'),null);
  clearDrafts();
  storage.userInfo='{"_id":"one"}';
  assert.equal(readDraft('a'),null);
  storage.setItem=()=>{throw Error('full')};
  assert.equal(checkpoint('a',draft('3')),null);
  delete globalThis.localStorage;
});
