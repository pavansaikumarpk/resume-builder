import test from 'node:test';
import assert from 'node:assert/strict';
import {applyReviewSelection,applyReviewSkillBatch,undoReviewSelection,reviewEvidenceTargets} from '../src/utils/reviewSession.js';
const session=base=>({base,version:2,history:[]});
const op=(id,overrides)=>({id,kind:'bullet',sectionKey:'experience',itemIndex:0,action:'remove',...overrides});
test('blank lines and removing first point do not shift later recommendation',()=>{
  const base={experience:[{description:['First','','Second','Third']}]};
  let r=applyReviewSelection(base,session(base),op('a',{bulletIndex:0,original:'First'}));
  assert.equal(r.ok,true);
  r=applyReviewSelection(r.data,r.session,op('b',{bulletIndex:2,original:'Second',action:'modify',value:'Second improved'}));
  assert.equal(r.ok,true);
  assert.deepEqual(r.data.experience[0].description,['','Second improved','Third']);
  const undone=undoReviewSelection(r.data,r.session);
  assert.deepEqual(undone.data.experience[0].description,['','Second','Third']);
});
test('flat custom point removal preserves date and next source index',()=>{
  const base={sections:[{key:'custom_a',type:'bullets',isCustom:true}],custom_a:[{date:'2024',text:'A'},{date:'2025',text:'B'}]};
  let r=applyReviewSelection(base,session(base),op('a',{sectionKey:'custom_a',bulletIndex:0,original:'A'}));
  r=applyReviewSelection(r.data,r.session,op('b',{sectionKey:'custom_a',itemIndex:1,bulletIndex:0,original:'B',action:'modify',value:'Better B'}));
  assert.equal(r.ok,true);
  assert.deepEqual(r.data.custom_a,[{date:'2025',text:'Better B'}]);
});
test('skill removal does not shift later skill decisions',()=>{
  const base={skills:[{category:'Languages',items:[{name:'C'},{name:'Python'},{name:'Java'}]}]};
  let r=applyReviewSelection(base,session(base),{id:'a',kind:'skill',categoryIndex:0,skillIndex:0,original:'C',action:'remove'});
  r=applyReviewSelection(r.data,r.session,{id:'b',kind:'skill',categoryIndex:0,skillIndex:2,original:'Java',action:'modify',value:'Java SE'});
  assert.equal(r.ok,true);
  assert.deepEqual(r.data.skills[0].items,[{name:'Python'},{name:'Java SE'}]);
});
test('manual changes block application, unrelated section edits remain',()=>{
  const base={experience:[{description:['First']}],summary:'Original'};
  assert.equal(applyReviewSelection({...base,experience:[{description:['Edited']}]},session(base),op('a',{bulletIndex:0,original:'First'})).ok,false);
  const r=applyReviewSelection({...base,summary:'User edited'},session(base),op('a',{bulletIndex:0,original:'First'}));
  assert.equal(r.ok,true);assert.equal(r.data.summary,'User edited');
});
test('duplicate addition across entries is blocked',()=>{
  const base={experience:[{description:['Built APIs']}],projects:[{description:['Built databases']}]};
  const r=applyReviewSelection(base,session(base),{id:'a',kind:'bulletAdd',sectionKey:'projects',itemIndex:0,action:'add',value:'Built APIs.'});
  assert.equal(r.ok,false);
});
test('legacy compressed index maps to raw index, including bullet marker',()=>{
  const base={experience:[{description:['First','','• Second']}]};
  const r=applyReviewSelection(base,{...session(base),version:1},op('a',{bulletIndex:1,original:'Second',action:'modify',value:'Improved second'}));
  assert.equal(r.ok,true);
  assert.deepEqual(r.data.experience[0].description,['First','','Improved second']);
});
test('duplicate skill across categories is rejected',()=>{
  const base={skills:[{category:'Languages',items:[{name:'Python'}]},{category:'Tools',items:[]}]};
  assert.equal(applyReviewSelection(base,session(base),{id:'a',kind:'skillAdd',action:'add',category:'Tools',value:'Python'}).ok,false);
});

test('skill alias addition across categories is rejected',()=>{
  const base={skills:[{category:'Backend',items:[{name:'REST API'}]}]};
  assert.equal(applyReviewSelection(base,session(base),{id:'a',kind:'skillAdd',action:'add',category:'Web',value:'REST APIs'}).ok,false);
});
test('applying a previously skipped recommendation clears its skipped state',()=>{
  const base={experience:[{description:['First','Second']}]};
  const r=applyReviewSelection(base,{...session(base),dismissed:['a']},op('a',{bulletIndex:0,original:'First'}));
  assert.equal(r.ok,true);assert.deepEqual(r.session.dismissed,[]);
});

test('evidence coach lists named visible entries only',()=>{
  const base={experience:[{company:'Hidden employer'}],projects:[{name:'Visible project'},{name:''}],sections:[{key:'projects',title:'Projects'}]};
  assert.deepEqual(reviewEvidenceTargets(base),[{id:'projects:0',sectionKey:'projects',itemIndex:0,label:'Projects: Visible project'}]);
});
test('confirmed evidence attaches to chosen entry and supports undo',()=>{
  const base={projects:[{name:'One',description:['Original one']},{name:'Two',description:['Original two']}]};
  const r=applyReviewSelection(base,session(base),{id:'evidence-R1-projects:1',kind:'bulletAdd',sectionKey:'projects',itemIndex:1,action:'add',value:'Tested Python scripts with fixtures'});
  assert.equal(r.ok,true);assert.deepEqual(r.data.projects[0],base.projects[0]);assert.deepEqual(r.data.projects[1].description,['Original two','Tested Python scripts with fixtures']);
  assert.deepEqual(undoReviewSelection(r.data,r.session).data,base);
});

test('removed section cannot receive a recommendation even if underlying data remains',()=>{
  const base={experience:[{company:'Employer',description:['First']}],sections:[{key:'experience'},{key:'projects'}]};
  const data={...base,sections:[{key:'projects'}]};
  assert.equal(applyReviewSelection(data,session(base),op('x',{bulletIndex:0,original:'First'})).ok,false);
});
test('duplicate hidden content does not block adding a visible point',()=>{
  const base={experience:[{description:['Built APIs']}],projects:[{name:'Project',description:['Tested code']}],sections:[{key:'projects'}]};
  const result=applyReviewSelection(base,session(base),{id:'evidence-R1-projects:0',kind:'bulletAdd',sectionKey:'projects',itemIndex:0,action:'add',value:'Built APIs'});
  assert.equal(result.ok,true);
});

const newSkill=(id,value,category='Tools')=>({id,kind:'skillAdd',action:'add',category,value,qualityStatus:'needs_confirmation',confirmed:true,newId:id,newCategoryId:'cat-'+id});
test('batch adds multiple categories and one undo restores the original resume',()=>{
 const base={summary:'Developer',sections:[{key:'summary'}]};
 const r=applyReviewSkillBatch(base,session(base),[newSkill('a','Azure'),newSkill('b','Docker'),newSkill('c','Java','Languages')],'batch-1');
 assert.equal(r.ok,true);
 assert.deepEqual(r.data.skills.map(c=>c.items.map(i=>i.name)),[['Azure','Docker'],['Java']]);
 assert.equal(r.session.history.length,3);
 assert.deepEqual(undoReviewSelection(r.data,r.session).data,base);
 assert.equal(undoReviewSelection(r.data,r.session).session.history.length,0);
});
test('invalid duplicate, unconfirmed or stale batch never partially applies',()=>{
 const base={skills:[]};
 const s=session(base);
 assert.equal(applyReviewSkillBatch(base,s,[newSkill('a','Azure'),newSkill('b','Azure')],'batch-1').ok,false);
 assert.equal(applyReviewSkillBatch(base,s,[newSkill('a','Azure'),{...newSkill('b','Docker'),confirmed:false}],'batch-2').ok,false);
 assert.equal(applyReviewSkillBatch({skills:[{category:'Manual',items:[]}]},s,[newSkill('a','Azure')],'batch-3').ok,false);
 assert.deepEqual(base,{skills:[]});assert.equal(s.history.length,0);
});
