const test=require('node:test');
const assert=require('node:assert/strict');
const {inventorySkills,regroupSkills}=require('../utils/skillGrouping');
test('grouping uses only source skills, preserves names, IDs and metadata',()=>{
 const source=[{category:'Existing',items:[{id:'original',name:'Python',level:'beginner'},'SQL']},'Docker'];
 const items=inventorySkills(source);
 const result=regroupSkills(items,{groups:[{category:'Languages',ids:['S1']},{category:'Tools',ids:['S3','S2']}]});
 assert.deepEqual(result[0].items[0],source[0].items[0]);
 assert.deepEqual(result.flatMap(g=>g.items.map(i=>i.name)),['Python','Docker','SQL']);
});
test('reject dropped, invented, duplicate IDs and invalid categories',()=>{
 const items=inventorySkills(['Python','SQL']);
 for(const groups of [[{category:'A',ids:['S1']}],[{category:'A',ids:['S1','S3']}],[{category:'A',ids:['S1','S1']}],[{category:'A',ids:['S1']},{category:'a',ids:['S2']}]]){
  assert.throws(()=>regroupSkills(items,{groups}));
 }
});
