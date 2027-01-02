import test from 'node:test';
import assert from 'node:assert/strict';
import {entryLines,pointText,skillText,pdfBulletLines} from '../src/components/pdf/pdfContent.js';
test('imported multiline and object bullets render without dropping content',()=>{
 assert.deepEqual(entryLines({description:'Built APIs\n\nTested code'}),['Built APIs','Tested code']);
 assert.deepEqual(entryLines({bulletPoints:[{text:'Built scripts'},'• Tested code']},'bulletPoints'),['Built scripts','Tested code']);
 assert.equal(pointText({text:'',content:'Maintained database'}),'Maintained database');
});
test('legacy skill groups and null items render safely',()=>{
 assert.equal(skillText('Python'),'Python');
 assert.equal(skillText({items:[null,{name:'React'},'Java']}),'React, Java');
 assert.deepEqual(pdfBulletLines(null),[]);
});

import {pdfFilename} from '../src/utils/pdfFilename.js';
test('Download names are readable and have one extension',()=>{
  assert.equal(pdfFilename('Job application.pdf.pdf'),'Job_application.pdf');
  assert.equal(pdfFilename('Untitled Resume',{personalInfo:{name:'Test Candidate'}}),'Test_Candidate_Resume.pdf');
  assert.equal(pdfFilename('../Developer / QA'),'Developer_QA.pdf');
  assert.equal(pdfFilename('...'),'Resume.pdf');
});
