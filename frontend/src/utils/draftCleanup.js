// Only repair well-known word joins. Never run substitutions over names, URLs or raw source text.
const joined = {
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
  return value.replace(/https?:\/\/\S+|\b[a-z]+\b/gi, (word) => {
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
      moved.push({ ...item, name: tools?.[1] || title, ...(tools ? { subtitle: tools[2] } : {}) });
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
  const seen = new Map();
  data.sections = data.sections.filter((s) => {
    if (!s.isCustom || !/^additional information$/i.test(s.title?.trim())) return true;
    const value = data[s.key];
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
