const test=require('node:test');
const assert=require('node:assert/strict');
const {sourceGrounded,matchesSchema,completionBudget}=require('../utils/importQuality');
const lines=[{page:1,line:1,text:'Example Student'},{page:1,line:2,text:'Developed Python APIs for 20 users'},{page:1,line:3,text:'JavaScript, C++, PostgreSQL'}];
test('import may normalize whitespace but must not invent a tool, metric or distinct skill',()=>{
 assert.equal(sourceGrounded({summary:'Developed Python APIs for\n20 users',skills:[{category:'Languages',items:[{name:'C++'}]}]},lines),true);
 assert.equal(sourceGrounded({summary:'Developed Python APIs for 200 users'},lines),false);
 assert.equal(sourceGrounded({skills:[{name:'Java'}]},lines),false);
 assert.equal(sourceGrounded({skills:[{name:'Docker'}]},lines),false);
 assert.equal(sourceGrounded({summary:'Developed scalable Python APIs'},lines),false);
});
test('complete strict schema requires explicit fields and rejects extra data',()=>{
 const parsed={personalInfo:{firstName:'Example',lastName:'Student',email:'',phone:'',linkedin:'',github:'',location:''},summary:'',experience:[],education:[],projects:[],skills:[],certifications:[],customSections:[]};
 assert.equal(matchesSchema(parsed),true);
 assert.equal(matchesSchema({...parsed,unknown:'x'}),false);
 assert.equal(matchesSchema({...parsed,skills:[{category:'Languages',items:['Python']}]}),false);
 assert.equal(matchesSchema({...parsed,summary:null}),false);
});
test('short imports use a smaller bounded output budget',()=>{
 assert.equal(completionBudget(800),1500);assert.equal(completionBudget(45000),7000);
});

test('complete imports must account for source facts once and under the correct employer',()=>{
 const source=['Asha Rao','Experience','North','Built APIs','South','Tested Python','Skills','Python'].map(text=>({text}));
 const job=(company,bullet)=>({company,position:'',location:'',startDate:'',endDate:'',description:[bullet]});
 const parsed={personalInfo:{firstName:'Asha',lastName:'Rao',phone:'',email:'',github:'',linkedin:'',location:''},summary:'',
 experience:[job('North','Built APIs'),job('South','Tested Python')],projects:[],skills:[{category:'Skills',items:[{name:'Python'}]}],education:[],certifications:[],customSections:[]};
 assert.equal(sourceGrounded(parsed,source),true);
 assert.equal(sourceGrounded({...parsed,experience:[],skills:[]},source),false);
 assert.equal(sourceGrounded({...parsed,skills:[{category:'Skills',items:Array(3).fill({name:'Python'})}]},source),false);
 assert.equal(sourceGrounded({...parsed,experience:[job('North','Tested Python'),job('South','Built APIs')]},source),false);
 assert.equal(sourceGrounded({...parsed,experience:[job('North','Built APIs'),job('South','')]},source),false);
});

test('a complete vocabulary still fails if skills and summary are exchanged',()=>{
 const {structureFromSource}=require('../utils/importFallback');
 const source=['Asha Rao','Summary','Developer','Skills','SQL'].map(text=>({text}));
 const parsed=structureFromSource(source);
 assert.equal(sourceGrounded(parsed,source),true);
 parsed.summary='SQL';parsed.skills[0].items[0].name='Developer';
 assert.equal(sourceGrounded(parsed,source),false);
});
