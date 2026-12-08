const arr=v=>Array.isArray(v)?v:[];
const txt=v=>typeof v==='string'?v.trim():'';
const norm=v=>txt(v).normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const visible=(data,k)=>!arr(data.sections).length||data.sections.some(s=>s?.key===k);
const blocked=new Set(['__proto__','prototype','constructor','personalInfo','personalDetails','importedText','importSource','education','certifications','sections','summary','skills','experience','projects']);
const skillKey=v=>{const k=norm(v).replace(/[\s._-]+/g,'');return ({js:'javascript',ts:'typescript',reactjs:'react',postgres:'postgresql',restapis:'restapi',restfulapis:'restapi',restfulapi:'restapi',node:'nodejs'})[k]||k;};
const contentKey=v=>norm(v).replace(/[^\p{L}\p{N}+#]+/gu,' ').trim();
function jobText(jd){
 // Employer policy is not candidate selection criteria. Keep the original JD
 // on the client, but remove the standard trailing EEO/legal block for review.
 const match=/\b(?:equal opportunity employer\s*(?:\(EEO\))?|equal employment opportunity statement|EEO statement|equal opportunity statement)\s*[-:–—]/i.exec(jd);
 return (match?jd.slice(0,match.index):jd).trim()||jd;
}
function additionTargets(data,points){
 const targets=[];
 const sections=[['experience','Experience'],['projects','Projects']];
 for(const s of arr(data.sections))if(s?.isCustom&&s.type==='list'&&typeof s.key==='string'&&!blocked.has(s.key)&&!s.key.startsWith('$')&&!s.key.includes('.'))sections.push([s.key,txt(s.title)||s.key]);
 for(const [key,title] of sections){
  if(!visible(data,key))continue;
  for(const [index,item] of arr(data[key]).entries()){
   if(!item||typeof item!=='object'||Array.isArray(item))continue;
   const name=['name','title','company','position','jobTitle','institution'].map(k=>txt(item[k])).find(Boolean);
   if(!name)continue;
   targets.push({id:'T'+(targets.length+1),kind:'bulletAdd',sectionKey:key,sectionTitle:title,itemIndex:index,itemTitle:name.slice(0,200),role:txt(item.position||item.jobTitle).slice(0,150),pointIds:points.filter(p=>p.kind==='bullet'&&p.sectionKey===key&&p.itemIndex===index).map(p=>p.id)});
   if(targets.length>=18)break;
  }
  if(targets.length>=18)break;
 }
 if(visible(data,'skills'))targets.push({id:'skills',kind:'skillAdd',sectionKey:'skills',sectionTitle:'Skills'});
 return targets;
}
function exactQuote(quote,jd){
 const q=txt(quote);
 return q&&q.length<=240&&norm(jd).includes(norm(q))?q:'';
}
const nonRequirement=q=>/\b(equal opportunity|protected veteran|disability|race, color|full time|no shift premium|relocation|travel|enrolled in university|university students|apprenticeship programs)\b/i.test(q);
function collectRequirements(raw,jd,points){
 const ids=new Set(points.filter(p=>p.source).map(p=>p.id)),seen=new Set(),out=[];
 for(const r of arr(raw).slice(0,15)){
  const quote=exactQuote(r?.quote,jd),status=r?.status;
  if(!quote||!['mentioned','not_shown','confirm'].includes(status)||seen.has(norm(quote)))continue;
  seen.add(norm(quote));
  const evidence=arr(r.evidenceIds).filter(id=>ids.has(id)).slice(0,4);
  out.push({quote,status:status==='mentioned'&&!evidence.length?'confirm':status,evidenceIds:evidence});
 }
 return out;
}
function collectAdditions(raw,targets,points,jd){
 const byId=new Map(targets.map(t=>[t.id,t])),out=[],seen=new Set();
 const existingSkills=new Set(points.filter(p=>p.kind==='skill').map(p=>skillKey(p.source)));
 const existingBullets=new Set(points.filter(p=>p.kind==='bullet').map(p=>contentKey(p.source)));
 const byTarget=new Map();
 for(const r of arr(raw).slice(0,20)){
  const target=byId.get(r?.targetId),quote=exactQuote(r?.jdQuote,jd),reason=txt(r?.reason);
  if(!target||!quote||nonRequirement(quote)||!reason||reason.length>260)continue;
  const skill=target.kind==='skillAdd',category=skill?(txt(r.category).slice(0,80)||'Relevant skills'):undefined;
  if((byTarget.get(target.id)||0)>=(skill?8:2))continue;
  const options=[];
  for(const value of arr(r.options).slice(0,2)){
   const text=txt(value),key=skill?skillKey(text):contentKey(text);
   if(!key||text.length>(skill?100:650)||(!skill&&text.split(/\s+/).length<5)||seen.has(target.kind+':'+key)||options.some(o=>contentKey(o.text)===contentKey(text)))continue;
   if(skill&&(existingSkills.has(key)||/[\[\]\r\n]/.test(text)))continue;
   if(!skill&&existingBullets.has(key))continue;
   // No concrete invented quantitative claims in proposed new achievements:
   // use a placeholder for new measurements. Numbers appearing in actual
   // JD terms (e.g. HTTP/2, S3) remain usable in skills.
   if(!skill){
    const without=text.replace(/\[actual [^\[\]\r\n]+\]/gi,'');
    const numbers=without.match(/\b[\w.+#/-]*\d[\w.+#/-]*%?/g)||[];
    if(numbers.some(token=>!(/^[a-z][a-z0-9.+#/-]*\d[a-z0-9.+#/-]*$/i.test(token)&&norm(jd).includes(norm(token)))))continue;
   }
   options.push({text,reason:'Only use this if it accurately reflects your own experience.',requiresConfirmation:true});
  }
  if(!options.length)continue;
  options.forEach(o=>seen.add(target.kind+':'+(skill?skillKey(o.text):contentKey(o.text))));
  byTarget.set(target.id,(byTarget.get(target.id)||0)+1);
  out.push({...target,id:'J'+(out.length+1),original:'',source:'',action:'add',category,options,reason,jdQuote:quote,priority:'high',qualityStatus:'needs_confirmation'});
  if(out.length>=10)break;
 }
 return out;
}
function diagnostics(data,jd,targets,points){
 const notices=[];
 if(/\benrolled in (?:a |an |the )?university\b|\bcurrently enrolled\b|\bmust be (?:a )?(?:current|enrolled) student\b/i.test(jd)){
  const graduate=/\bgraduate\b|\bgraduated\b/i.test(txt(data.summary));
  notices.push({kind:'eligibility',message:graduate?'This job requires current university enrollment, but your summary identifies you as a graduate. Confirm eligibility before applying; do not change your education status unless it is true.':'This job requires current enrollment. Check that you meet the requirement; resume tailoring cannot establish eligibility.'});
 }
 const empty=targets.filter(t=>t.kind==='bulletAdd'&&!t.pointIds.length);
 for(const t of empty.slice(0,4))notices.push({kind:'quality',message:t.itemTitle+' has no achievement bullets. Add actual responsibilities, tools or results relevant to this role.'});
 const skills=new Set(),duplicates=new Set();
 for(const p of points.filter(p=>p.kind==='skill')){const k=skillKey(p.source);if(skills.has(k))duplicates.add(p.source);skills.add(k);}
 for(const s of [...duplicates].slice(0,4))notices.push({kind:'quality',message:'Repeated skill: '+s+'. Check whether this is a duplicate or a PDF import error before editing.'});
 for(const t of targets.filter(t=>t.kind==='bulletAdd'&&/[-–—]$/.test(t.itemTitle)).slice(0,3))notices.push({kind:'quality',message:'Project or experience title may be incomplete: '+t.itemTitle+'. Check the original document.'});
 return notices;
}
// Conservative lexical backstop for explicit, recognizable technical terms.
// No inferred roles, invented skills, legal terms or fabricated match scores.
const TECH=['JavaScript','TypeScript','Python','Java','C++','C#','React','Angular','Vue.js','Node.js','Express.js','Spring Boot','FastAPI','Django','Flask','HTML','CSS','SQL','PostgreSQL','MySQL','MongoDB','Redis','Docker','Kubernetes','AWS','Azure','Google Cloud','Git','GitHub Actions','CI/CD','Linux','REST APIs','GraphQL','Microservices','Kafka','RabbitMQ','Pandas','NumPy','PyTorch','TensorFlow','Machine learning','Deep learning','LangChain','LangGraph','Unit testing','Integration testing','JUnit','Pytest','Playwright','Terraform','Data analysis','ETL','Power BI','Excel','Tableau'];
const escape=v=>v.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\module.exports={jobText,additionTargets,collectRequirements,collectAdditions,diagnostics};');
function findTerm(text,term){
 return new RegExp('(^|[^a-z0-9_.+#])('+escape(term)+')(?=$|[^a-z0-9_+#])','i').exec(text)?.[2]||'';
}
function lexicalRequirements(jd,points){
 const out=[];
 for(const term of TECH){
  const quote=findTerm(jd,term);
  if(!quote)continue;
  const ids=points.filter(p=>findTerm(p.source||'',term)).map(p=>p.id).slice(0,4);
  out.push({quote,status:ids.length?'mentioned':'not_shown',evidenceIds:ids,lexical:true});
  if(out.length>=12)break;
 }
 return out;
}
function lexicalAdditions(jd,points,targets){
 if(!targets.some(t=>t.id==='skills'))return [];
 const missing=lexicalRequirements(jd,points).filter(r=>r.status==='not_shown').slice(0,5);
 return collectAdditions(missing.map(r=>({targetId:'skills',options:[r.quote],category:'Relevant skills',reason:'Explicit JD keyword not found in the current resume. Add only if you genuinely have this skill.',jdQuote:r.quote})),targets,points,jd);
}
function emptyEntrySuggestions(targets,existing,limit=3){
 return targets.filter(t=>t.kind==='bulletAdd'&&!t.pointIds.length&&!existing.some(p=>p.kind==='bulletAdd'&&p.sectionKey===t.sectionKey&&p.itemIndex===t.itemIndex)).slice(0,limit).map((t,i)=>({
  ...t,id:'Q'+(i+1),basis:'quality',original:'',source:'',action:'add',jdQuote:'',priority:'medium',qualityStatus:'needs_confirmation',
  reason:'This entry has no achievement bullets. Describe what you actually did, using relevant details if they fit the job.',
  options:[{text:'Contributed to [actual task or project] using [actual tools or methods], resulting in [actual deliverable or outcome].',reason:'Replace every placeholder with your actual experience.',requiresConfirmation:true}]
 }));
}
module.exports={jobText,additionTargets,collectRequirements,collectAdditions,diagnostics,lexicalRequirements,lexicalAdditions,emptyEntrySuggestions};
