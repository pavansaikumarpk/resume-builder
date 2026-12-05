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
