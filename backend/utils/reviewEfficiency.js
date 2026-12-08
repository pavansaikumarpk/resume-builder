const {exactRows}=require('./draftCompat');
const {collectImpactIdeas}=require('./impactIdeas');
const keptReason='Original retained by the review; no material change recommended.';
function expandDraftRows(raw,ids){
 // Compatibility for complete legacy responses only; strict provider schema
 // requires keptIds for new requests. Never infer missing IDs as kept.
 if(!Object.hasOwn(raw||{},'keptIds'))return exactRows(raw?.decisions,ids);
 if(!Array.isArray(raw.keptIds)||!Array.isArray(raw.decisions))throw Error('Incomplete AI decisions');
 const kept=raw.keptIds.map(id=>({id,action:'keep',options:[],reason:keptReason,jdQuote:''}));
 if(raw.decisions.some(row=>!row||!['modify','remove','add'].includes(row.action)))throw Error('Invalid AI decision');
 const rows=exactRows([...kept,...raw.decisions],ids);
 rows.impactIdeas=collectImpactIdeas(raw.impactIdeas,ids);
 rows.additions=Array.isArray(raw.additions)?raw.additions:[];
 rows.requirements=Array.isArray(raw.requirements)?raw.requirements:[];
 rows.expansionProvided=Array.isArray(raw.requirements)&&Array.isArray(raw.additions);
 return rows;
}
function groupProposals(proposals,limit=24){
 const groups=new Map();
 for(const p of proposals){if(!groups.has(p.sourceId))groups.set(p.sourceId,[]);groups.get(p.sourceId).push(p);}
 const batches=[];let current=[];
 for(const group of groups.values()){
  if(current.length&&current.length+group.length>limit){batches.push(current);current=[];}
  current.push(...group);
 }
 if(current.length)batches.push(current);
 return batches;
}
function rankVerifiedOptions(proposals,verdicts){
 const rank=p=>{const v=verdicts.get(p.id);return v?.approved?(v.impact==='high'?2:v.impact==='medium'?1:0):0;};
 return [...proposals].sort((a,b)=>rank(b)-rank(a));
}
module.exports={expandDraftRows,groupProposals,rankVerifiedOptions};
