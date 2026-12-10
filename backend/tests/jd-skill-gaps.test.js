const test=require('node:test');
const assert=require('node:assert/strict');
const {createRecommendations}=require('../utils/recommendations');
const {buildSkillGaps}=require('../utils/skillGaps');
const jd='Applied AI Engineer. Own AI product strategy and product roadmap, leveraging LLMs and machine learning. Build and deploy NLP and AI assistants and AI automation platforms. Experience developing and launching AI products/features from scratch. Experience in a data science or machine learning role. Experience owning machine learning projects. Great Python, SQL, or other programming language skills. Hands-on experience with deep learning libs (TensorFlow, Keras, PyTorch, etc.). Knowledge of version control, model deployment, and developer environments. Evidence of impressive mathematical and statistical knowledge. Set success metrics and lead cross-functional teams.';
const base={summary:'Backend developer',experience:[{description:['Developed Node.js APIs and MongoDB services']}],skills:[{category:'Programming',items:[{name:'Python (Basic)'},{name:'JavaScript'}]},{category:'Tools',items:[{name:'Git'}]}],sections:[{key:'summary'},{key:'experience'},{key:'skills'}]};
test('a complete all-kept review still returns actual applied-AI JD gaps using one draft call',async()=>{
 let calls=0;
 const result=await createRecommendations(base,jd,async(_system,payload,_tokens,config)=>{
  calls++;assert.equal(payload.extractSkills,true);assert.ok(config.jsonSchema.properties.skillRequirements);
  return {keptIds:payload.points.map(p=>p.id),decisions:[],impactIdeas:[],skillRequirements:[]};
 },{includeSkillGaps:true});
 const added=result.items.filter(p=>p.kind==='skillAdd'),names=added.map(p=>p.options[0].text);
 for(const name of ['SQL','Large Language Models (LLMs)','Natural Language Processing (NLP)','Machine Learning','Deep Learning','TensorFlow','Keras','PyTorch','Model Deployment','Statistical Analysis','Mathematics','AI Product Development','ML Project Ownership','Product Strategy & Roadmaps'])assert.ok(names.includes(name),name);
 for(const name of ['Python','Java','Version Control','LangChain','Groq','Hugging Face'])assert.ok(!names.includes(name),name);
 assert.equal(calls,1);assert.equal(result.reviewedPointCount,5);assert.equal(result.changedPointCount,added.length);assert.equal(result.skillSuggestionCount,added.length);
 assert.ok(added.every(p=>p.action==='add'&&p.qualityStatus==='needs_confirmation'&&p.options[0].requiresConfirmation));
 assert.equal(base.skills[0].items.length,2);
});
test('role-specific non-tech skills accepted only when JD quote contains the actual skill, aliases deduplicated',()=>{
 const result=buildSkillGaps({skills:['LLM','Python (Basic)']},'Need payroll reconciliation, inventory management and LLMs. Python or SQL.',[
  {name:'Payroll reconciliation',category:'Finance',jdQuote:'Need payroll reconciliation',priority:'high'},
  {name:'Inventory management',category:'Operations',jdQuote:'inventory management',priority:'medium'},
  {name:'Docker',category:'Tools',jdQuote:'inventory management',priority:'high'},
  {name:'SQL',category:'Programming',jdQuote:'not in the description',priority:'high'}
 ],[],[]);
 const names=result.map(p=>p.options[0].text);
 assert.deepEqual(new Set(names),new Set(['Payroll reconciliation','Inventory management','SQL']));
});
test('skills mentioned in projects but missing from skill section are distinguished, no personal data sent',()=>{
 const result=buildSkillGaps({skills:[]},'Need SQL and Docker experience.',[],[{kind:'bullet',source:'Built a SQL reporting pipeline'}],[]);
 assert.equal(result.find(p=>p.options[0].text==='SQL').evidenceStatus,'mentioned_elsewhere');
 assert.equal(result.find(p=>p.options[0].text==='Docker').evidenceStatus,'not_evidenced');
});
