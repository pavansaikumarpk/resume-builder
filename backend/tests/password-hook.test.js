const test=require('node:test');
const assert=require('node:assert/strict');
const User=require('../models/usermodel');
const bcrypt=require('bcryptjs');
test('local signup hashes passwords and Google signup does not require one',async()=>{
 const original=User.collection.insertOne;
 const writes=[];
 User.collection.insertOne=async doc=>{writes.push(doc);return {acknowledged:true,insertedId:doc._id};};
 try{
  const local=new User({username:'Example User',email:'fictional@example.invalid',password:'not-a-real-password'});
  await local.save();
  assert.equal(await bcrypt.compare('not-a-real-password',local.password),true);
  assert.notEqual(writes[0].password,'not-a-real-password');
  const google=new User({username:'Example User',email:'google@example.invalid',authProvider:'google'});
  await google.save();
  assert.equal(writes[1].password,undefined);
 }finally{User.collection.insertOne=original;}
});
