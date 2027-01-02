import { pointText, skillText, entryLines, printableResume, sectionTitles as titles } from '../components/pdf/pdfContent.js';
import { quickMatch } from './quickMatch.js';

const list = value => Array.isArray(value) ? value : [];
const clean = value => typeof value === 'string' ? value.trim().replace(/\s+/g,' ') : '';
// Never promote a responsibility ("responsible for") into a completed achievement.
export function polishLine(value) {
  if (typeof value !== 'string') return value;
  const text = value.trim().replace(/^[•▪]\s*/, '').replace(/[ \t]+/g, ' ');

  return text.replace(/^I (developed|built|tested|designed|implemented|managed|created|wrote|maintained|analyzed|supported|improved)\b/i,
    (_, verb) => verb[0].toUpperCase()+verb.slice(1))
    .replace(/^(?:I was )?responsible for (\w+)\b/i, (whole, word) =>
      /^(developing|building|testing|designing|implementing|managing|creating|writing|maintaining|analyzing|supporting|improving)$/i.test(word) ? word[0].toUpperCase()+word.slice(1) : whole);
}

function distinct(rows, read) {
  const seen = new Set();
  return rows.filter(row=>{
    const text=clean(read(row)).replace(/\.$/,'');
    if (!text || seen.has(text)) return false;
    seen.add(text);
    return true;
  });
}

// Operates only on a working copy. Keep dates, job order and custom content intact.
export function organizeDraft(data, projectsFirst = false) {
  const seen = new Set();
  const sections = list(data.sections).filter(s=>{
    if (!s?.key || seen.has(s.key)) return false;
    seen.add(s.key);
    return true;
  });
  for (const [key,title] of Object.entries(titles)) {
    if (!seen.has(key) && (key==='personalDetails' || (key==='summary' ? clean(data.summary) : list(data[key]).length)))
      sections.push({key,title,isCustom:false});
  }
  for (const section of sections) {
    if (!clean(section.title) && Object.hasOwn(titles,section.key)) section.title=titles[section.key];
  }
  for (const key of ['experience','projects']) {
    if (!Array.isArray(data[key])) continue;
    data[key]=data[key].filter(e=>e && (entryLines(e).length ||
      [e.position,e.title,e.jobTitle,e.company,e.name,e.subtitle,e.link,e.date,e.startDate,e.endDate,e.location].some(clean)));
    for (const entry of data[key]) {
      if (Array.isArray(entry.description))
        entry.description=distinct(entry.description.map(polishLine),pointText);
    }
  }
  if (Array.isArray(data.skills)) {
    for (const group of data.skills) if (Array.isArray(group?.items))
      group.items=distinct(group.items,pointText);
    data.skills=data.skills.filter(g=>skillText(g).trim());
  }
  const work=list(data.experience).some(e=>entryLines(e).length);
  const projects=list(data.projects).some(e=>entryLines(e).length);
  const middle = work && projects && projectsFirst ? ['projects','experience','skills','education'] :
    work ? ['experience','projects','skills','education'] :
    projects ? ['projects','education','skills','experience'] : ['education','experience','projects','skills'];
  const order=['personalDetails','summary',...middle,'certifications'];
  const priority=s=>order.includes(s.key)?order.indexOf(s.key):order.length;
  data.sections=sections.sort((a,b)=>priority(a)-priority(b));
}

export function exportIssues(data) {
  const p=data.personalInfo||data.personalDetails||{};
  const name=clean(p.name)||clean(p.firstName)||clean(p.lastName);
  const issues=[];
  if (!name || /^(?:your name|full name|first name|name here)$/i.test(name)) issues.push('your name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(p.email)) &&
      String(p.phone||'').replace(/\D/g,'').length<7) issues.push('an email or phone number');
  if (!printableResume(data).sections.length) issues.push('resume content');
  return issues;
}

const generic=/\b(?:results[- ]driven|highly motivated|self[- ]starter|dynamic professional|passionate about|seeking (?:a|an) (?:challenging|exciting)|proven track record|hard[- ]working individual)\b/i;
const tokens=s=>new Set((clean(s).toLowerCase().match(/[\p{L}][\p{L}\d+#.-]{2,}/gu)||[])
  .map(word=>word.replace(/\.+$/,'')).filter(word=>!['and','the','for','with','from','using','that','was','are'].includes(word)));
const figures=s=>s.match(/\d+(?:[.,]\d+)*(?:%|\+|x\b|ms\b)?/gi)||[];
// A matching tool alone does not establish responsibility for a task.
const claimFamilies = [
  /\bdocument(?:ation|ed|ing)\b/i,
  /\b(?:unit tests?|unit testing)\b/i,
  /\bregression test(?:s|ing)?\b/i,
  /\b(?:code reviews?|review(?:ed|ing) code)\b/i,
  /\b(?:production|deployed|deployment|deploying)\b/i,
  /\b(?:trained|training|fine[- ]tun\w+)\b/i,
  /\b(?:managed|supervised|directed|led|leadership|headed)\b/i,
  /\b(?:owned|ownership)\b/i,
  /\b(?:edge cases?|boundary cases?)\b/i,
];
export function supportedRewrite(text,source,summary=false) {
  if (!clean(text) || generic.test(text) || /https?:\/\/|@|\[.*?\]|\b(?:native speaker|bilingual|fluent in|years? of experience)\b/i.test(text)) return false;
  if (quickMatch(source,text).notFound.length) return false;
  if (claimFamilies.some(pattern=>pattern.test(text) && !pattern.test(source))) return false;
  const before=figures(source), after=figures(text);
  if (summary ? after.some(x=>!before.includes(x)) : before.sort().join('|')!==after.sort().join('|')) return false;
  const original=tokens(source);
  const overlap=[...tokens(text)].filter(word=>original.has(word));


  if (summary) return overlap.length>=3 && clean(text).split(' ').length>=10 && text.length<=420;
  if (overlap.length<Math.min(2,Math.max(1,original.size-1)) || text.length>Math.max(120,source.length*1.55)) return false;
  return !quickMatch(text,source).notFound.length;
}

// Only use explicit skill labels shared with the job. Never infer a job title or years of experience.
export function localProfile(data,posting) {
  if (clean(data.summary) && !generic.test(data.summary)) return '';
  const skills=quickMatch(list(data.skills).map(skillText).join(', '),posting).mentioned;
  if (skills.length<2) return '';
  const role=list(data.experience).map(e=>clean(e?.position)).find(t=>t && t.length<65 && !/\d{4}/.test(t));
  const project=list(data.projects).map(e=>clean(e?.name)).find(t=>t && t.length<65);
  if (!role && !project) return '';
  return [role,project && 'Project: '+project,skills.slice(0,4).join(' · ')].filter(Boolean).join('  |  ');
}
