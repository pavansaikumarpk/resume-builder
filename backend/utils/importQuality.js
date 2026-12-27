// Import is extraction, not generation: require the model to copy candidate
// facts from the PDF. Strict schema bounds the response structure; a separate
// local check rejects new or changed factual text before it enters the editor.
const string={type:'string'};
const strings={type:'array',items:string};
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const array=properties=>({type:'array',items:object(properties)});
const schema=object({
 personalInfo:object({firstName:string,lastName:string,email:string,phone:string,linkedin:string,github:string,location:string}),
 summary:string,
 experience:array({company:string,position:string,location:string,startDate:string,endDate:string,description:strings}),
 education:array({institution:string,degree:string,fieldOfStudy:string,location:string,startDate:string,endDate:string,description:strings}),
 projects:array({name:string,link:string,date:string,description:strings}),
 skills:array({category:string,items:array({name:string})}),
 certifications:array({name:string,issuer:string,date:string}),
 customSections:array({title:string,text:string,items:strings})
});
// Normalize layout punctuation and whitespace, but preserve meaningful '+',
// '#' and '%' and token boundaries (Java is not JavaScript).
const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#%]+/gu,' ').trim().replace(/\s+/g,' ');
function sourceGrounded(parsed,sourceLines){
 if(!parsed||typeof parsed!=='object'||!Array.isArray(sourceLines))return false;
 const source=' '+normalize(sourceLines.map(p=>p.text).join(' '))+' ';
 let leaves=0;
 function walk(value,key='',depth=0){
  if(depth>12)return false;
  if(typeof value==='string'){
   // Categories/custom headings organize content and may use generic labels.
   if(key==='category'||key==='title')return value.length<=160;
   if(!value.trim())return true;
   if(++leaves>2500||value.length>25000)return false;
   const normalized=normalize(value);
   if(!normalized)return true;
   return source.includes(' '+normalized+' ');
  }
  if(Array.isArray(value))return value.length<=1000&&value.every(v=>walk(v,key,depth+1));
  return value!==null&&typeof value==='object'&&Object.entries(value).every(([k,v])=>walk(v,k,depth+1));
 }
 return walk(parsed)&&leaves>0&&(!matchesSchema(parsed)||reconciles(parsed,sourceLines));
}
function matchesSchema(value,shape=schema,depth=0){
 if(depth>15)return false;
 if(shape.type==='string')return typeof value==='string'&&value.length<=25000;
 if(shape.type==='array')return Array.isArray(value)&&value.length<=1000&&value.every(v=>matchesSchema(v,shape.items,depth+1));
 if(shape.type==='object')return value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===shape.required.length&&shape.required.every(k=>Object.hasOwn(value,k)&&matchesSchema(value[k],shape.properties[k],depth+1));
 return false;
}
const completionBudget=length=>Math.min(7000,Math.max(1500,Math.ceil(length/3)+850));
module.exports={schema,sourceGrounded,matchesSchema,completionBudget};

// A full schema response is an extraction, so require the reverse check too.
// Count occurrences rather than allowing one source mention to justify many.
function reconciles(parsed, lines) {
 const {sectionKind}=require('./importFallback');
 const words=text=>normalize(text).split(' ').filter(Boolean);
 const remaining=new Map(), regions=new Map();
 let section='header';
 for(const {text} of lines){
  const heading=sectionKind(text);
  if(heading&&!(section==='skills'&&heading==='custom'&&/:$/.test(text))){section=heading;continue;}
  const tokens=words(text);
  for(const word of tokens)remaining.set(word,(remaining.get(word)||0)+1);
  if(!regions.has(section))regions.set(section,[]);
  regions.get(section).push(tokens.join(' '));
 }
 const labels=[];
 const labeledLines=lines.map(({text})=>normalize(text));
 // When explicit section boundaries exist, a globally matching phrase
 // is insufficient evidence for moving it into another named section.
 const scoped=new Map([...regions].map(([k,v])=>[k,' '+v.join(' ')+' ']));
 function consume(value,key,scope){
  if(typeof value==='string'){
   if(key==='category'||key==='title'){labels.push(value);return true;}
   const phrase=normalize(value);
   if(phrase&&scope&&!scope.includes(' '+phrase+' '))return false;
   for(const word of words(value)){
    if(!remaining.get(word))return false;
    remaining.set(word,remaining.get(word)-1);
   }
   return true;
  }
  return Object.entries(value).every(([k,v])=>consume(v,k,scope));
 }
 for(const [field,content] of Object.entries(parsed)){
  if(!consume(content,field,scoped.get(field)))return false;
 }
 // Labels can be conventional headings, or copied inline category names.
 for(const label of labels){
  const phrase=normalize(label);
  if(!phrase||!labeledLines.some(line=>line===phrase||line.startsWith(phrase+' ')))continue;
  for(const word of words(label)){
   if(remaining.get(word))remaining.set(word,remaining.get(word)-1);
  }
 }
 if([...remaining.values()].some(Boolean))return false;

 // Locate entry boundaries in reading order. Scope each bullet to the
 // interval before the next employer/project, including wrapped bullets.
 for(const [kind,fields] of [['experience',['company','position']],['projects',['name']],['education',['institution','degree']]]){
  const entries=parsed[kind];
  if(!entries.length)continue;
  const body=' '+(regions.get(kind)||lines.map(l=>normalize(l.text))).join(' ')+' ';
  let cursor=0;
  const positions=[];
  for(const entry of entries){
   const offsets=fields.map(k=>normalize(entry[k])).filter(Boolean)
    .map(v=>body.indexOf(' '+v+' ',cursor)).filter(i=>i>=0);
   if(!offsets.length)return false;
   const start=Math.min(...offsets);
   positions.push(start);
   cursor=start+1;
  }
  for(const [i,entry] of entries.entries()){
   const span=body.slice(positions[i],positions[i+1]===undefined?undefined:positions[i+1]+1);
   if(![...Object.values(entry).filter(v=>typeof v==='string'),...entry.description].every(value=>!normalize(value)||span.includes(' '+normalize(value)+' ')))return false;
  }
 }
 return true;
}
