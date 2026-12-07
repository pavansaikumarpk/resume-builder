const {numericSafe}=require('./draftCompat');
const clean=v=>typeof v==='string'?v.trim():'';
function collectImpactIdeas(raw,ids){
 const allowed=new Set(ids),result=new Map();
 if(!Array.isArray(raw))return result;
 for(const item of raw.slice(0,4)){
  if(!item||!allowed.has(item.id)||result.has(item.id))continue;
  const template=clean(item.template),question=clean(item.question);
  const fields=[...template.matchAll(/\[actual [^\[\]\r\n]{2,75}\]/gi)];
  if(!fields.length||fields.length>4||template.length>650||!question||question.length>240)continue;
  const outside=template.replace(/\[actual [^\[\]\r\n]{2,75}\]/gi,'');
  if(/[\[\]]/.test(outside))continue;
  result.set(item.id,{text:template,reason:question,requiresConfirmation:true});
 }
 return result;
}
function usableImpactIdea(point,idea){
 if(!idea||point.kind!=='bullet'||!point.source)return false;
 const outside=idea.text.replace(/\[actual [^\[\]\r\n]{2,75}\]/gi,'').replace(/(^|\s)%/g,'$1');
 return numericSafe(point.source,outside,true);
}
module.exports={collectImpactIdeas,usableImpactIdea};
