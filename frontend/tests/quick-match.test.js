import test from 'node:test';
import assert from 'node:assert/strict';
import {quickMatch,resumeEvidence} from '../src/utils/quickMatch.js';
test('literal boundaries and equivalent aliases prevent Java/JavaScript confusion',()=>{
 const result=quickMatch('JavaScript, NodeJS, PostgreSQL, C++ and Docker','Java, JavaScript, Node.js, PostgreSQL, C++, Kubernetes');
 assert.deepEqual(result.mentioned,['JavaScript','C++','Node.js','PostgreSQL']);
 assert.deepEqual(result.notFound,['Java','Kubernetes']);
});
test('empty and unsupported job text are not an ATS score',()=>{
 assert.deepEqual(quickMatch('some experience','excellent communication and ownership'),{mentioned:[],notFound:[],total:0});
});
test('exclude contact and raw imported text from local editor match',()=>{
 const text=resumeEvidence({personalInfo:{email:'docker@example.invalid'},summary:'Python services',importedText:'Kubernetes',experience:[{description:['Built REST APIs']}]});
 assert.ok(text.includes('Python')&&text.includes('REST APIs'));assert.ok(!text.includes('example.invalid')&&!text.includes('Kubernetes'));
});

test('Node.js does not accidentally count as the JavaScript abbreviation',()=>{assert.deepEqual(quickMatch('Node.js services','Node.js backend development'),{mentioned:['Node.js'],notFound:[],total:1});});
