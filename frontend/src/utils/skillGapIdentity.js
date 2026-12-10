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

export {gapSkillKey,existingSkillNames,alreadyListed};
