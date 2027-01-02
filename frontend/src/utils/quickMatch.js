import { professionTerms } from './professionTerms.js';
// An intentionally limited, local job keyword check. This is not an ATS
// score, a semantic assessment, an LLM response or a claim of qualification.
const TERMS=[
 ...professionTerms,
 ['Prompt engineering',['prompt engineering','prompt design','prompt optimisation','prompt optimization','prompt-engineering']],
 ['Generative AI',['generative ai','genai','gen ai']],
 ['ChatGPT',['chatgpt','chat gpt']],['Claude',['claude','anthropic claude']],['Gemini',['gemini']],
 ['LLM evaluation',['llm evaluation','llm evals','test llm outputs','evaluate llm outputs','model evaluation']],
 ['Prompt frameworks',['prompt framework','prompt frameworks']],
 ['AI agents',['ai agents','ai agent','agentic ai']],
 ['Few-shot prompting',['few-shot prompting','few shot prompting','few-shot prompts']],
 ['Zero-shot prompting',['zero-shot prompting','zero shot prompting','zero-shot prompts']],
 ['OpenAI API',['openai api','openai apis']],
 ['JavaScript',['javascript','js']],['TypeScript',['typescript','ts']],['Java',['java']],['Python',['python']],['C++',['c++']],['C#',['c#']],['C',['c programming','c language']],['Go',['golang','go language']],['Rust',['rust']],['Swift',['swift']],['Kotlin',['kotlin']],['React',['react','react.js','reactjs']],['Angular',['angular']],['Vue',['vue','vue.js','vuejs']],['Node.js',['node.js','nodejs','node js']],['Express',['express.js','expressjs','express js']],['Spring Boot',['spring boot']],['FastAPI',['fastapi','fast api']],['Django',['django']],['Flask',['flask']],['HTML',['html','html5']],['CSS',['css','css3']],['SQL',['sql','structured query language']],['PostgreSQL',['postgresql','postgres']],['MySQL',['mysql']],['MongoDB',['mongodb','mongo db']],['Redis',['redis']],['Docker',['docker']],['Kubernetes',['kubernetes','k8s']],['AWS',['aws','amazon web services']],['Azure',['azure','microsoft azure']],['Google Cloud',['gcp','google cloud']],['Git',['git']],['GitHub Actions',['github actions']],['CI/CD',['ci/cd','continuous integration','continuous delivery']],['Linux',['linux']],['REST APIs',['rest api','rest apis','restful api','restful apis','restful services']],['GraphQL',['graphql']],['Microservices',['microservices','microservice architecture']],['Kafka',['kafka','apache kafka']],['Pandas',['pandas']],['NumPy',['numpy']],['PyTorch',['pytorch']],['TensorFlow',['tensorflow']],['Machine learning',['machine learning']],['Deep learning',['deep learning']],['LLMs',['llm','llms','large language models','large language model']],['RAG',['rag','retrieval augmented generation','retrieval-augmented generation']],['LangChain',['langchain']],['LangGraph',['langgraph']],['Testing',['unit testing','integration testing','automated testing','test automation']],['JUnit',['junit']],['Pytest',['pytest']],['Playwright',['playwright']],['Terraform',['terraform']],['Agile',['agile','scrum']],['Data analysis',['data analysis','data analytics']],['ETL',['etl','extract transform load']],['Power BI',['power bi','powerbi']],['Excel',['excel']],['Tableau',['tableau']],['Data pipelines',['data pipeline','data pipelines']],['System design',['system design']]
];
const escape=s=>s.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&');
const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const pattern=alias=>new RegExp('(^|[^a-z0-9_.+#])'+escape(alias)+'(?=$|[^a-z0-9_+#])','i');
// Only retain expressions for the fixed dictionary. Never cache user-entered skills.
const patterns=new Map(TERMS.flatMap(([,aliases])=>aliases.map(alias=>[alias,pattern(alias)])));
function contains(text,alias){
 return text.includes(alias) && (patterns.get(alias)||pattern(alias)).test(text);
}
export function skillSourceLine(term,lines){
 const aliases=term.toLowerCase()==='apis'?['api','apis']:TERMS.find(([name])=>name===term)?.[1]||[term.toLowerCase()];
 const checks=aliases.map(a=>patterns.get(a)||pattern(a));
 return lines.find(line=>{
  const normalized=normalize(line);
  return checks.some(check=>check.test(normalized));
 });
}
export function quickMatch(resume,jd){
 const source=normalize(resume).slice(0,100000),target=normalize(jd).slice(0,30000);
 const mentioned=[],notFound=[];
 // Generic API experience is broader than REST. Do not infer REST from API.
 if (/\bapis?\b/.test(target) && !/\b(?:rest(?:ful)?|openai) apis?\b/.test(target))
   (/\bapis?\b/.test(source)?mentioned:notFound).push('APIs');
 for(const [term,aliases] of TERMS){
  if(!aliases.some(a=>contains(target,a)))continue;
  (aliases.some(a=>contains(source,a))?mentioned:notFound).push(term);
 }
 return {mentioned,notFound,total:mentioned.length+notFound.length};
}
export function resumeEvidence(data){
 if(!data||typeof data!=='object')return '';
 const reserved=new Set(['personalInfo','personalDetails','importedText','importSource','sections','__proto__','constructor','prototype']);
 const values=[];
 const visit=(value,depth=0)=>{
  if(depth>8||values.length>=2000)return;
  if(typeof value==='string'){values.push(value.slice(0,3000));return;}
  if(Array.isArray(value)){for(const item of value)visit(item,depth+1);return;}
  if(value&&typeof value==='object')for(const [key,v] of Object.entries(value)){
   if(!reserved.has(key)&&!['id','email','phone','url','link','href','slug','address','linkedin','github'].includes(key))visit(v,depth+1);
  }
 };
 for(const key of ['summary','experience','projects','skills','education','certifications'])visit(data[key]);
 for(const section of Array.isArray(data.sections)?data.sections:[])if(section?.isCustom&&typeof section.key==='string'&&!reserved.has(section.key))visit(data[section.key]);
 return values.join('\n').slice(0,100000);
}
