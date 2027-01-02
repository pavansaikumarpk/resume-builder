// Rule-based fallback: copy source text only. Uncertain entry boundaries are
// preserved as editable custom text instead of assigning facts to the wrong job.
const emptyResume=()=>({
 personalInfo:{firstName:'',lastName:'',email:'',phone:'',linkedin:'',github:'',location:''},
 summary:'',experience:[],education:[],projects:[],skills:[],certifications:[],customSections:[]
});
const key=value=>value.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const headings=new Map();
for(const [section,aliases] of Object.entries({
 summary:['Summary','Professional Summary','Profile','About Me','Career Objective','Objective','Personal Statement'],
 experience:['Experience','Work Experience','Professional Experience','Employment','Employment History','Creative Experience','Creative & Content Experience','Creative Content Experience','Internships','Relevant Experience'],
 projects:['Projects','Generative AI Projects','AI Projects','Machine Learning Projects','Personal Projects','Academic Projects','Selected Projects','Selected Creative Projects','Creative Projects','Technical Projects','Portfolio Projects'],
 education:['Education','Academic Background','Academic Qualifications','Qualifications'],
 skills:['Skills','Technical Skills','Core Skills','Key Skills','Competencies','Skills and Tools','Skills & Tools'],
 certifications:['Certifications','Certificates','Licenses and Certifications','Licenses & Certifications'],
 custom:['Activities','Leadership','Awards','Achievements','Extracurriculars','Extracurricular Activities','Languages','Publications','Interests','Volunteer Experience','Additional Information','Hobbies','References','Original Imported Content','Imported Content']
})) for(const alias of aliases)headings.set(key(alias),section);
const bullet=/^\s*[•●▪◦‣–—*-]\s+/u;
const contactEmail=/[\p{L}\p{N}._%+\-]+@[\p{L}\p{N}.\-]+\.[A-Za-z]{2,}/u;
const contactPhone=/(?<![\p{L}\d])(?:\+?\d[\d(). \-]{7,}\d)(?![\p{L}\d])/u;
const urlFor=(line,domain)=>line.match(new RegExp('(?:https?://)?(?:www\\.)?'+domain+'\\.com/[^\\s|,;]+','i'))?.[0]||'';
function addCustom(resume,title,lines){
 if(lines.length)resume.customSections.push({title,text:lines.join('\n'),items:[]});
}
function parseHeader(resume,lines){
 const leftovers=[];
 for(let i=0;i<lines.length;i++){
  const original=lines[i];
  let remaining=original;
  const p=resume.personalInfo;
  if(i===0 && /^[\p{L}\p{M}][\p{L}\p{M} .'’\-]{1,100}$/u.test(original) && !headings.has(key(original))){
   // Keep the visible full name intact if the PDF prints it without spaces.
   const words=original.split(/\s+/u);
   p.firstName=words.shift();p.lastName=words.join(' ');continue;
  }
  for(const [field,match] of [['email',remaining.match(contactEmail)?.[0]],['linkedin',urlFor(remaining,'linkedin')],['github',urlFor(remaining,'github')]]){
   if(match&&!p[field]){p[field]=match;remaining=remaining.replace(match,'');}
  }
  const phone=remaining.match(contactPhone)?.[0];
  if(phone&&!p.phone&&phone.replace(/\D/g,'').length>=9&&phone.replace(/\D/g,'').length<=15){p.phone=phone;p.phone=p.phone.trim();remaining=remaining.replace(phone,'');}
  remaining=remaining.replace(/^[\s|;,]+|[\s|;,]+$/g,'');
  // A comma-separated place on the same line as an explicit contact value
  // is recognizable without guessing a location from the candidate's history.
  if(!p.location&&remaining!==original&&/^[\p{L}\p{M} .'-]+,\s*[\p{L}\p{M} .'-]+$/u.test(remaining))p.location=remaining;
  else if(remaining)leftovers.push(remaining);
 }
 addCustom(resume,'Additional Information',leftovers);
}
function parseSkills(resume,lines){
 let category='Skills',items=[];
 const flush=()=>{if(items.length){resume.skills.push({category,items:items.map(name=>({name}))});items=[];}};
 for(let line of lines){
  line=line.replace(bullet,'').trim();
  const match=line.match(/^([^:]{1,80}):\s*(.*)$/);
  if(match){flush();category=match[1].trim();line=match[2];}
  if(line)items.push(...line.split(/[,;|]/).map(s=>s.trim()).filter(Boolean));
 }
 flush();
}
function parseEntries(resume,section,title,records){
 const groups=[];
 let headers=[],descriptions=[],lastBullet=null;
 const save=()=>{
  if(!headers.length||!descriptions.length)return false;
  groups.push({header:headers.join(' '),description:descriptions});
  headers=[];descriptions=[];lastBullet=null;return true;
 };
 for(const record of records){
  const line=record.text;
  if(bullet.test(line)){
   if(!headers.length){addCustom(resume,title,records.map(x=>x.text));return;}
   descriptions.push(line.replace(bullet,'').trim());
   lastBullet=record;continue;
  }
  if(!descriptions.length){headers.push(line);continue;}
  const indented=Number.isFinite(record.indent)&&Number.isFinite(lastBullet.indent)&&record.indent>lastBullet.indent+3;
  const sameFont=record.font&&record.font===lastBullet.font;
  const differentFont=record.font&&lastBullet.font&&record.font!==lastBullet.font;
  const previous=descriptions.at(-1);
  if(indented||(sameFont&&!/[.!?]$/.test(previous)&&/^\p{Ll}/u.test(line))){
   descriptions[descriptions.length-1]+=' '+line;continue;
  }
  // A distinct font is evidence of a new entry header, not a wrapped bullet.
  // Without that evidence we preserve the exact original section instead.
  if(differentFont&&save()){headers.push(line);continue;}
  addCustom(resume,title,records.map(x=>x.text));return;
 }
 if(!save()){addCustom(resume,title,records.map(x=>x.text));return;}
 for(const {header,description} of groups){
  if(section==='experience')resume.experience.push({company:'',position:header,location:'',startDate:'',endDate:'',description});
  else resume.projects.push({name:header,link:'',date:'',description});
 }
}
function structureFromSource(sourceLines){
 const resume=emptyResume();
 const sections=[];
 let current={kind:'header',title:'',lines:[],records:[]};
 for(const entry of sourceLines){
  const value=String(entry.text||'').trim();
  if(!value)continue;
  const section=headings.get(key(value.replace(/:$/,'')));
  if(section){sections.push(current);current={kind:section,title:value.replace(/:$/,''),lines:[],records:[]};}
  else {current.lines.push(value);current.records.push({...entry,text:value});}
 }
 sections.push(current);
 for(const {kind,title,lines,records} of sections){
  if(!lines.length)continue;
  if(kind==='header')parseHeader(resume,lines);
  else if(kind==='summary')resume.summary=[resume.summary,lines.join(' ')].filter(Boolean).join('\n');
  else if(kind==='skills')parseSkills(resume,lines);
  else if(kind==='experience'||kind==='projects')parseEntries(resume,kind,title,records);
  else if(kind==='education' && lines.length<=3){
   const school=/\b(?:university|college|institute|school|academy|polytechnic)\b/i;
   const degree=/^(?:bachelor|master|doctor|diploma|[bm]\.?\s?(?:tech|sc|ba|ca|com|eng)|ph\.?d)\b/i;
   const reversed=degree.test(lines[0]) && school.test(lines[1]||'');
   if(!reversed && !school.test(lines[0])){addCustom(resume,title,lines);continue;}
   const row={institution:lines[reversed?1:0],degree:reversed?lines[0]:degree.test(lines[1]||'')?lines[1]:'',
    fieldOfStudy:'',location:'',startDate:'',endDate:'',description:[]};
   row.description=lines.slice(row.degree?2:1);
   for(const field of ['institution','degree']){
    const dates=row[field].match(/^(.+?)\s+((?:19|20)\d{2})\s*[-–—]\s*((?:19|20)\d{2}|Present)$/i);
    if(dates && !row.startDate && !(Number(dates[3])<Number(dates[2])))
     [row[field],row.startDate,row.endDate]=dates.slice(1);
   }
   resume.education.push(row);
  }else if(kind==='certifications'&&lines.every(line=>bullet.test(line))){
   resume.certifications.push(...lines.map(line=>({name:line.replace(bullet,'').trim(),issuer:'',date:''})));
  }else addCustom(resume,title,lines);
 }
 return resume;
}
module.exports={structureFromSource,sectionKind:text=>headings.get(key(text))};
