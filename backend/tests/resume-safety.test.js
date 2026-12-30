const test = require('node:test');
const assert = require('node:assert/strict');
const { validateResumeObject, publicResumeDTO } = require('../utils/resumeSafety');
test('valid resume fields accepted, dangerous keys and deep structures rejected', () => {
  assert.equal(validateResumeObject({experience:[{description:['Used Node.js']}]}), true);
  for (const raw of ['{"__proto__":{"x":1}}','{"x":{"constructor":{}}}','{"x":{"$set":1}}','{"a.b":1}']) {
    assert.equal(validateResumeObject(JSON.parse(raw)), false);
  }
  let deep = {};
  for (let i=0;i<25;i++) deep={deep};
  assert.equal(validateResumeObject(deep),false);
  assert.equal(validateResumeObject([]),false);
});
test('public profile omits raw import text, internal user identifiers and hidden fields', () => {
  const result=publicResumeDTO({user:'private-id',slug:'sample',resumeData:{importedText:'private raw PDF',importSource:{secret:true},personalInfo:{firstName:'Sample',email:'public@example.org',phone:'private-phone'},custom_secret:'hidden',projects:[{name:'Project',internal:'private'}],experience:[{company:'Acme',description:['Built APIs']}],skills:[{category:'Languages',items:[{name:'Python'}]}]}});
  const encoded=JSON.stringify(result);
  assert.equal(result.resumeData.personalInfo.firstName,'Sample');
  assert.equal(result.resumeData.projects[0].name,'Project');
  for (const secret of ['private-id','private raw PDF','private-phone','hidden','importSource','internal']) assert.equal(encoded.includes(secret),false);
});
test('Public profiles honor hidden sections and entries without exposing object metadata',()=>{
  const result=publicResumeDTO({resumeData:{
    sections:[{key:'summary',hidden:true},{key:'personalDetails',isVisible:false},{key:'skills',hidden:true}],
    summary:'private summary',personalInfo:{email:'private@example.invalid'},skills:['private skill'],
    experience:[{company:'private company',isVisible:false},{company:'Example',description:[{text:'Visible bullet',extra:'private fields'},{text:'private line',hidden:true}]}],
    projects:[{name:'private project',hidden:true},{name:'Example'}]
  }});
  assert.ok(!JSON.stringify(result).includes('private'));
  assert.deepEqual(result.resumeData.experience[0].description,['Visible bullet']);
  assert.equal(result.resumeData.projects.length,1);
});
