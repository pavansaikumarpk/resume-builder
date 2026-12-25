// A conservative skill identity, not a proficiency assessment.
// Preserve distinct technologies (Java/JavaScript, C/C++/C#).
const clean=v=>typeof v==='string'?v.trim():'';
const aliases={
 js:'javascript',ts:'typescript',reactjs:'react',node:'nodejs',postgres:'postgresql',
 'largelanguagemodels(llms)':'llms','naturallanguageprocessing(nlp)':'naturallanguageprocessing',
 llm:'llms',largelanguagemodel:'llms',largelanguagemodels:'llms',
 nlp:'naturallanguageprocessing',rag:'retrievalaugmentedgeneration',
 ml:'machinelearning',genai:'generativeai',k8s:'kubernetes',
 restapis:'restapi',restfulapis:'restapi',restfulapi:'restapi',
 statanalysis:'statisticalanalysis',statistics:'statisticalanalysis',
 statisticalknowledge:'statisticalanalysis',mathematicalknowledge:'mathematics',
 gitversioncontrol:'git',modelserving:'modeldeployment'
};
function gapSkillKey(value){
 const k=clean(value).normalize('NFKC').toLowerCase()
  .replace(/\s*\((?:basic|beginner|intermediate|advanced|expert|familiar|learning|proficient)\)\s*$/i,'')
  .replace(/^(?:basic|beginner|intermediate|advanced|expert)\s+(?:in\s+)?/i,'')
  .replace(/[\s._-]+/g,'');
 return aliases[k]||k;
}
function existingSkillNames(skills){
 return (Array.isArray(skills)?skills:[]).flatMap(g=>typeof g==='string'?[g]:(Array.isArray(g?.items)?g.items:[]).map(v=>typeof v==='string'?v:v?.name)).flatMap(v=>clean(v).split(/[,;\n|]+/).map(clean).filter(Boolean));
}
function alreadyListed(name,names){
 const key=gapSkillKey(name),keys=names.map(gapSkillKey);
 return keys.includes(key)||(key==='versioncontrol'&&keys.some(k=>['git','svn','mercurial','gitversioncontrol'].includes(k)));
}

// Explicit JD terminology fallback: covers common technical and product roles.
// The model supplies additional role-specific requirements in the same draft call.
// Every suggestion remains a possible addition, not an assertion of experience.
const TERMS=[
 ['Adobe Premiere Pro','Video Editing',['Adobe Premiere Pro','Premiere Pro']],['DaVinci Resolve','Video Editing',['DaVinci Resolve']],
 ['Adobe After Effects','Video Editing',['Adobe After Effects','After Effects']],['Final Cut Pro','Video Editing',['Final Cut Pro']],
 ['Python','Programming',['Python']],['SQL','Programming',['SQL','Structured Query Language']],
 ['JavaScript','Programming',['JavaScript']],['TypeScript','Programming',['TypeScript']],['Java','Programming',['Java']],
 ['C++','Programming',['C++']],['C#','Programming',['C#']],['Go','Programming',['Golang']],['Rust','Programming',['Rust']],
 ['Large Language Models (LLMs)','Artificial Intelligence',['Large Language Models (LLMs)','Large Language Models','LLMs','LLM']],
 ['Generative AI','Artificial Intelligence',['Generative AI','GenAI']],
 ['Natural Language Processing (NLP)','Artificial Intelligence',['Natural Language Processing (NLP)','Natural Language Processing','NLP']],
 ['RAG','Artificial Intelligence',['Retrieval-Augmented Generation','Retrieval Augmented Generation','RAG']],
 ['Prompt Engineering','Artificial Intelligence',['Prompt Engineering']],
 ['Agentic AI','Artificial Intelligence',['Agentic AI','AI agents']],
 ['AI Assistants','Artificial Intelligence',['AI assistants']],['AI Automation','Artificial Intelligence',['AI automation platforms','AI automation']],
 ['Machine Learning','Machine Learning',['Machine Learning']],['Deep Learning','Machine Learning',['Deep Learning']],
 ['Data Science','Machine Learning',['Data Science']],['Model Evaluation','Machine Learning',['Model Evaluation']],
 ['Feature Engineering','Machine Learning',['Feature Engineering']],['TensorFlow','AI Frameworks',['TensorFlow']],
 ['Keras','AI Frameworks',['Keras']],['PyTorch','AI Frameworks',['PyTorch']],
 ['LangChain','AI Frameworks',['LangChain']],['LangGraph','AI Frameworks',['LangGraph']],['Hugging Face','AI Frameworks',['Hugging Face']],
 ['Model Deployment','Deployment & Tools',['Model Deployment','Model Serving']],
 ['Statistical Analysis','Data Analytics',['Statistical Knowledge','Statistical Analysis','Statistics']],
 ['Mathematics','Data Analytics',['Mathematical Knowledge','Mathematical and Statistical Knowledge','Mathematics']],
 ['Data Analysis','Data Analytics',['Data Analysis','Data Analytics']],['Pandas','Data Analytics',['Pandas']],['NumPy','Data Analytics',['NumPy']],
 ['AI Product Development','Product Engineering',['developing and launching AI products/features','developing and launching AI products','AI product development']],
 ['ML Project Ownership','Product Engineering',['owning machine learning projects','ML project ownership']],
 ['Product Strategy & Roadmaps','Product Engineering',['product vision, strategy, and roadmap','product roadmap','product strategy','product roadmaps']],
 ['Success Metrics','Product Engineering',['success metrics','success measures']],
 ['Cross-functional Collaboration','Product Engineering',['cross-functional teams','collaborate cross-functionally','cross-functional collaboration']],
 ['Risk Assessment','Product Engineering',['risk assessment']],
 ['Version Control','Deployment & Tools',['version control']],['Git','Deployment & Tools',['Git']],
 ['Docker','Deployment & Tools',['Docker']],['Kubernetes','Deployment & Tools',['Kubernetes']],
 ['CI/CD','Deployment & Tools',['CI/CD','continuous integration']],
 ['AWS','Cloud',['AWS','Amazon Web Services']],['Azure','Cloud',['Azure']],['Google Cloud','Cloud',['Google Cloud','GCP']],
 ['REST APIs','Backend',['REST APIs','REST API','RESTful APIs','RESTful API']],['FastAPI','Backend',['FastAPI']],
 ['Node.js','Backend',['Node.js','NodeJS']],['React','Frontend',['React','React.js']],['Angular','Frontend',['Angular']],
 ['PostgreSQL','Databases',['PostgreSQL','Postgres']],['MySQL','Databases',['MySQL']],['MongoDB','Databases',['MongoDB']],['Redis','Databases',['Redis']],
 ['Excel','Data Analytics',['Excel']],['Power BI','Data Analytics',['Power BI']],['Tableau','Data Analytics',['Tableau']]
];
const extraKeys={'largelanguagemodels(llms)':'llms','naturallanguageprocessing(nlp)':'naturallanguageprocessing'};
function identity(name){const k=gapSkillKey(name);return extraKeys[k]||k;}
const plain=v=>clean(v).normalize('NFKC').replace(/\s+/g,' ');
const escape=v=>v.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&');
function findPhrase(source,term){
 if(!term)return '';
 const pattern=new RegExp('(^|[^\\p{L}\\p{N}_+#.])('+escape(plain(term))+')(?=$|[^\\p{L}\\p{N}_+#])','iu');
 return plain(source).match(pattern)?.[2]||'';
}
function termsFor(name){
 const k=identity(name);
 const t=TERMS.find(([n,,a])=>identity(n)===k||a.some(x=>identity(x)===k));
 return t||[name,'Relevant skills',[name]];
}
function buildSkillGaps(data,jd,modelRows,points,facts){
 const names=existingSkillNames(data.skills),keys=new Set(names.map(identity));
 const existingCategories=(Array.isArray(data.skills)?data.skills:[]).map(g=>clean(g?.category)).filter(Boolean);
 const evidence=points.filter(p=>p.kind!=='skill').map(p=>p.source).concat(facts||[]).join('\n');
 const seen=new Set(),candidates=[];
 const add=(name,category,quote,priority,matchType='explicit',relevance='')=>{
  name=clean(name);category=clean(category);quote=plain(quote);
  if(!name||name.length>80||/[\r\n<>\[\]]/.test(name)||!quote||quote.length>240||!plain(jd).toLowerCase().includes(quote.toLowerCase()))return;
  const [canonical,defaultCategory,variants]=termsFor(name);
  // A model cannot turn a JD quote into an unrelated invented skill. Unknown
  // skills are accepted only when the proposed name actually occurs in the quote.
  if(matchType==='explicit'&&![canonical,...variants].some(v=>findPhrase(quote,v)))return;
  if(matchType==='related'&&(!clean(relevance)||clean(relevance).length>180||quote.length<4))return;
  const key=identity(canonical);
  if(seen.has(key)||keys.has(key)||alreadyListed(canonical,names))return;
  seen.add(key);
  const targetCategory=defaultCategory==='Relevant skills'&&category&&category.length<=50&&!/[\r\n<>\[\]]/.test(category)?category:defaultCategory;
  const categoryName=existingCategories.find(c=>gapSkillKey(c)===gapSkillKey(targetCategory))||targetCategory;
  const mentioned=[canonical,...variants].some(v=>findPhrase(evidence,v));
  candidates.push({name:canonical,category:categoryName,jdQuote:quote,priority:matchType==='related'||priority==='medium'?'medium':'high',matchType,relevance:clean(relevance),evidenceStatus:mentioned?'mentioned_elsewhere':'not_evidenced'});
 };
 // The explicit scan runs even when the model returns no recommendations.
 // Prefer the model's ranked, verbatim JD requirement evidence for known skills.
 const model=(Array.isArray(modelRows)?modelRows:[]).slice(0,32);
 for(const row of model){if(row&&typeof row==='object'&&row.matchType!=='related')add(row.name,row.category,row.jdQuote,row.priority);}
 for(const [name,category,variants] of TERMS){
  const quote=variants.map(v=>findPhrase(jd,v)).find(Boolean);
  if(quote)add(name,category,quote,'high');
 }
 // Optional role-related skills are suggestions to consider, never presented
 // as requirements. A narrow local fallback handles common LLM application roles.
 for(const row of model){if(row?.matchType==='related')add(row.name,row.category,row.jdQuote,'medium','related',row.relevance);}
 const llmContext=['Large Language Models','LLMs','LLM','AI assistants','AI automation platforms'].map(v=>findPhrase(jd,v)).find(Boolean);
 if(llmContext){
  for(const [name,category,relevance] of [
   ['Prompt Engineering','Artificial Intelligence','Useful for designing and evaluating LLM prompts.'],
   ['Generative AI','Artificial Intelligence','Relevant to LLM-powered product development.'],
   ['RAG','Artificial Intelligence','Useful for grounding AI assistants in external knowledge.'],
   ['LangChain','AI Frameworks','One possible framework for building LLM applications.'],
   ['LangGraph','AI Frameworks','One possible framework for orchestrating AI workflows.'],
   ['Agentic AI','Artificial Intelligence','Relevant to assistant and automation workflows.']
  ])add(name,category,llmContext,'medium','related',relevance);
 }
 const rank=(a,b)=>(b.priority==='high')-(a.priority==='high')||(b.evidenceStatus==='mentioned_elsewhere')-(a.evidenceStatus==='mentioned_elsewhere');
 return [...candidates.filter(p=>p.matchType==='explicit').sort(rank).slice(0,24),...candidates.filter(p=>p.matchType==='related').sort(rank).slice(0,8)].map((s,i)=>({
  id:'SUG'+(i+1),kind:'skillAdd',sectionKey:'skills',sectionTitle:'JD skill suggestions',category:s.category,source:'',original:'',action:'add',
  options:[{text:s.name,requiresConfirmation:true,reason:s.matchType==='related'?s.relevance:s.evidenceStatus==='mentioned_elsewhere'?'This term appears in other resume content; confirm your actual proficiency.':'The job requests this skill. Add it only if you have learned or used it.'}],
  reason:s.matchType==='related'?'Related to this role; not an explicit job requirement.':s.evidenceStatus==='mentioned_elsewhere'?'Mentioned elsewhere in your resume but not listed as a skill.':'Requested by the job, but not established in the supplied resume.',
  jdQuote:s.jdQuote,priority:s.priority,qualityStatus:'needs_confirmation',evidenceStatus:s.evidenceStatus,matchType:s.matchType
 }));
}
module.exports={buildSkillGaps,gapSkillKey,existingSkillNames,alreadyListed};
