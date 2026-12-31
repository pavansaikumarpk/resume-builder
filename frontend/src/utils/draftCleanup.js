// Only repair well-known word joins. Never run substitutions over names, URLs or raw source text.
const joined = {
  highquality: 'high-quality',
  performancecritical: 'performance-critical',
  resumetailoring: 'resume tailoring',
  keywordextraction: 'keyword extraction',
  jsonschema: 'JSON schema',
  earlycareer: 'early-career',
  handson: 'hands-on',
  fullstack: 'full-stack',
  aipowered: 'AI-powered',
  humanintheloop: 'human-in-the-loop',
  memoryintensive: 'memory-intensive',
  pythonbased: 'Python-based',
  contextaware: 'context-aware',
  realtime: 'real-time',
  endtoend: 'end-to-end',
  largescale: 'large-scale',
  aibased: 'AI-based',
  userfriendly: 'user-friendly',
  aigenerated: 'AI-generated',
};
export function repairWords(value) {
  if (typeof value !== 'string') return value;
  return value.replace(/https?:\/\/\S+|[\u2010\u2011]|\b[a-z]+\b/gi, (word) => {
    if (word === '\u2010' || word === '\u2011') return '-';
    const replacement = Object.hasOwn(joined, word.toLowerCase()) ? joined[word.toLowerCase()] : null;
    return replacement
      ? /^[A-Z]/.test(word)
        ? replacement[0].toUpperCase() + replacement.slice(1)
        : replacement
      : word;
  });
}
const header =
  /^(?:(?:generative ai|machine learning|software|academic|selected|technical|personal|portfolio|ai|research|engineering|data science) )?projects\s*[:–-]?\s+(.+)$/i;
const flatJob =
  /^(.+?)\s+((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w* \d{4})\s*[-–—]\s*((?:[A-Z][a-z]{2,8} \d{4})|Present)\s+(.+?\b(?:Intern|Developer|Engineer|Analyst|Consultant|Manager|Designer|Associate))\s+([^,]+,\s*[^,]+)$/;
const stack =
  /^(.+?)\s+((?:Python|JavaScript|Java|React(?:\.js)?|TypeScript|Node\.js|C\+\+|SQL|FastAPI|Django|Go|Rust|LangChain),\s+.+)$/i;
export function cleanDraft(data) {
  const repairs = new Set();
  const fix = (text) => {
    const output = repairWords(text);
    if (text !== output) repairs.add('repaired joined words');
    return output;
  };
  if (data.summary) data.summary = fix(data.summary);
  for (const item of [
    ...(Array.isArray(data.experience) ? data.experience : []),
    ...(Array.isArray(data.projects) ? data.projects : []),
  ]) {
    if (Array.isArray(item?.description)) item.description = item.description.map(fix);
  }
  for (const edu of Array.isArray(data.education) ? data.education : []) {
    if (!edu || edu.startDate || edu.endDate || typeof edu.institution !== 'string') continue;
    const dates = edu.institution.match(/^(.+?)\s+((?:19|20)\d{2})\s*[-–—]\s*((?:19|20)\d{2}|Present)$/i);
    if (dates && !(Number(dates[3]) < Number(dates[2]))) {
      [edu.institution, edu.startDate, edu.endDate] = dates.slice(1);
      repairs.add('separated education dates');
    }
  }
  let projects = false;
  const moved = [];
  if (Array.isArray(data.experience))
    data.experience = data.experience.filter((item) => {
      if (!item?.position || item.company || item.location || item.startDate || item.endDate) {
        projects = false;
        return true;
      }
      const job = item.position.match(flatJob);
      if (job) {
        const [, company, startDate, endDate, position, location] = job;
        Object.assign(item, { company, startDate, endDate, position, location });
        repairs.add('separated job titles, dates and locations');
        projects = false;
        return true;
      }
      const section = item.position.match(header);
      const title = section?.[1] || item.position;
      const tools = title.match(stack);
      if (section && (/\s[–—-]\s/.test(title) || tools)) projects = true;
      if (!projects || (!section && !tools && !/\s[–—-]\s/.test(title))) {
        projects = false;
        return true;
      }
      item.name = tools?.[1] || title;
      if (tools) item.subtitle = tools[2];
      moved.push(item);
      return false;
    });
  if (moved.length) {
    data.projects = [...moved, ...(Array.isArray(data.projects) ? data.projects : [])];
    if (!data.sections.some((s) => s.key === 'projects'))
      data.sections.splice(data.sections.findIndex((s) => s.key === 'experience') + 1, 0, {
        key: 'projects',
        title: 'Projects',
        isCustom: false,
      });
    repairs.add('separated projects from employment');
  }
  // Fallback PDF imports leave unparsed header lines in Additional Information.
  // Move only standalone, recognizable fields. Preserve ambiguous lines verbatim.
  const personal = data.personalInfo || data.personalDetails;
  const seen = new Map();
  data.sections = data.sections.filter((s) => {
    if (!s.isCustom || !/^additional information$/i.test(s.title?.trim())) return true;
    if (s.hidden || s.isVisible === false) return true;
    let value = data[s.key];
    if (personal && typeof personal === 'object' && typeof value === 'string' && s.type === 'text') {
      const remaining = value.split(/\r?\n/).filter(line => {
        const text = line.trim();
        const website = /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|in|me|app|ai|co)(?:\/[^\s]*)?$/i;
        const headline = /^(?:[\p{L}+#.]+ ){1,6}(?:Engineer|Developer|Analyst|Designer|Consultant|Manager|Scientist|Architect|Specialist)$/iu;
        const field = website.test(text) ? 'website' : headline.test(text) ? 'headline' : null;
        if (!field || (personal[field] && personal[field] !== text)) return true;
        personal[field] = text;
        repairs.add('restored header details');
        return false;
      });
      if (remaining.length !== value.split(/\r?\n/).length) {
        value = data[s.key] = remaining.join('\n').trim();
        if (!value) {
          delete data[s.key];
          return false;
        }
      }
    }
    if (typeof value !== 'string' && !Array.isArray(value)) return true;
    const type = s.type + ':' + typeof value;
    if (!seen.has(type)) {
      seen.set(type, s.key);
      return true;
    }
    const key = seen.get(type);
    if (key !== s.key) {
      data[key] =
        typeof value === 'string'
          ? [
              ...new Set(
                (data[key] + '\n' + value)
                  .split('\n')
                  .map((v) => v.trim())
                  .filter(Boolean),
              ),
            ].join('\n')
          : [...data[key], ...value];
      delete data[s.key];
    }
    repairs.add('merged repeated headings');
    return false;
  });
  return [...repairs];
}
