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
 return walk(parsed)&&leaves>0;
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
