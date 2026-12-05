// The editor accepts extensible JSON; reject unsafe keys and oversized/deep trees.
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function validateResumeObject(root) {
  if (!isRecord(root)) return false;
  const stack = [[root, 0]];
  let visited = 0;
  while (stack.length) {
    const [v, depth] = stack.pop();
    if (++visited > 25000 || depth > 20) return false;
    if (typeof v === 'string' && v.length > 150000) return false;
    if (v === null || typeof v !== 'object') continue;
    if (Array.isArray(v) && v.length > 3000) return false;
    for (const [key, value] of Object.entries(v)) {
      if (['__proto__','constructor','prototype'].includes(key) || key.startsWith('$') || key.includes('.')) return false;
      stack.push([value, depth + 1]);
      if (stack.length > 25000) return false;
    }
  }
  return true;
}
const str = (v) => typeof v === 'string' ? v : '';
const record = (v) => isRecord(v) ? v : {};
const list = (v) => Array.isArray(v) ? v : [];
const lines = (v) => Array.isArray(v) ? v.filter(x => typeof x === 'string') : str(v);
const pick = (v, keys) => Object.fromEntries(keys.map(k => [k, str(record(v)[k])]));
// Only publish fields actually rendered by the public profile. Never expose the
// original imported PDF, hidden sections, internal metadata or owner identifier.
function publicResumeDTO(doc) {
  const data = record(doc.resumeData);
  const info = data.personalInfo || data.personalDetails;
  return { title: str(doc.title), slug: str(doc.slug), resumeData: {
    personalInfo: pick(info, ['name','firstName','lastName','email','linkedin','github']),
    summary: str(data.summary),
    experience: list(data.experience).map(x => ({...pick(x,['position','jobTitle','title','company','startDate','endDate','duration']),description:lines(record(x).description)})),
    projects: list(data.projects).map(x => ({...pick(x,['name','title','link']),description:lines(record(x).description)})),
    skills: list(data.skills).map(x => typeof x === 'string' ? x : ({
      name:str(record(x).name),category:str(record(x).category),
      items:list(record(x).items).map(y => typeof y === 'string' ? y : {name:str(record(y).name)})
    }))
  }};
}
module.exports = { validateResumeObject, publicResumeDTO };
