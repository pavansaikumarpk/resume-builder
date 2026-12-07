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
