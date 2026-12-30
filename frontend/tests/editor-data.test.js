import test from 'node:test';
import assert from 'node:assert/strict';
import {editorData, editorLines} from '../src/utils/editorData.js';
import {printableResume} from '../src/components/pdf/pdfContent.js';
import {exportIssues} from '../src/utils/resumeQuality.js';

test('Older resumes reopen with editable contact and all standard sections in their saved order',()=>{
  const original={
    personalDetails:{name:'Test Person',email:'person@example.invalid'},
    certifications:[{name:'Training'}], experience:[null,{position:'Engineer'}],
    sections:[{key:'experience',title:'Employment'},null,{key:'experience'},{key:'custom_a',isCustom:true,title:'Awards',type:'text'}],
    custom_a:'Prize',importedText:'source only'
  };
  const before=structuredClone(original);
  const draft=editorData(original);
  assert.deepEqual(original,before);
  assert.deepEqual(draft.personalInfo,original.personalDetails);
  assert.deepEqual(draft.sections.slice(0,2).map(s=>s.title),['Employment','Awards']);
  assert.equal(new Set(draft.sections.map(s=>s.key)).size,8);
  assert.equal(draft.experience.length,1);
  assert.deepEqual(exportIssues(draft),[]);
  assert.deepEqual(printableResume(draft).sections.map(s=>s.key),['experience','custom_a','certifications']);
  assert.deepEqual(editorData(draft),draft);
});

test('Legacy skills survive subsequent category edits and retain separate identities',()=>{
  const result=editorData({skills:['Java','Python',{category:'Tools',items:['Git',{name:'Docker',id:'item-id'}]}]});
  assert.equal(new Set(result.skills.map(g=>g.id)).size,3);
  assert.deepEqual(result.skills.flatMap(g=>g.items.map(i=>i.name)),['Java','Python','Git','Docker']);
  assert.equal(result.skills[2].items[1].id,'item-id');
  assert.deepEqual(editorData(result),result);
});

test('Structured bullets display as text without discarding in-progress whitespace',()=>{
  assert.equal(editorLines([{text:'Built APIs'},'Tested ', '',{content:'Reviewed changes'}]),'Built APIs\nTested \n\nReviewed changes');
});
