import { quickMatch, resumeEvidence, skillSourceLine } from './quickMatch.js';
import { alreadyListed, existingSkillNames, gapSkillKey } from './skillGapIdentity.js';
import { pointText, skillText } from '../components/pdf/pdfContent.js';

const list = (v) => (Array.isArray(v) ? v : []);
const words = (s) =>
  new Set(
    String(s)
      .toLowerCase()
      .match(/[\p{L}\d][\p{L}\d+#.-]*/gu)
      ?.map((s) => s.replace(/\.+$/, ''))
      .filter(
        (s) =>
          s.length > 2 &&
          ![
            'and',
            'the',
            'for',
            'with',
            'our',
            'your',
            'you',
            'from',
            'that',
            'are',
            'this',
            'will',
            'have',
            'work',
            'experience',
            'skills',
            'using',
            'job',
            'role',
            'required',
          ].includes(s),
      ) || [],
  );
const lines = (jd) =>
  jd
    .split(/\n|[•▪]|(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
const join = (entry) =>
  [entry?.name, entry?.position, entry?.company, ...list(entry?.description).map(pointText)]
    .filter(Boolean)
    .join(' ');
export function quickPlan(data, jobDescription, ai = {}) {
  const target = words(jobDescription),
    evidence = resumeEvidence(data);
  const score = (value) => [...words(value)].filter((w) => target.has(w)).length;
  const sort = (rows, read) =>
    rows
      .map((row) => ({ row, score: score(read(row)) }))
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.row);
  const jdLines = lines(jobDescription);
  const match = quickMatch(evidence, jobDescription);
  const points = [];
  for (const section of ['experience', 'projects']) {
    list(data[section]).forEach((entry, i) =>
      list(entry?.description).forEach((value, j) => {
        if (typeof value === 'string' && value.trim() && value.length <= 600)
          points.push({ section, i, j, id: 'p' + points.length, text: value });
      }),
    );
  }
  const ordered = sort(points, (p) => p.text);
  const context = [
    data.summary,
    ...list(data.skills).map(skillText),
    ...list(data.experience).map((x) => x?.position),
    ...list(data.projects).map((x) => x?.name),
    resumeEvidence({ ...data, experience: [], projects: [], skills: [], summary: '' }),
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 2600);
  // Keep the complete posting locally. Bound the single AI call even for long postings.
  const excerpt =
    jobDescription.length <= 11000
      ? jobDescription
      : jobDescription.slice(0, 8000) + '\n…\n' + jobDescription.slice(-2997);
  let budget = 17300 - excerpt.length - context.length;
  const request = {
    jobDescription: excerpt,
    context,
    points: ordered
      .slice(0, 24)
      .filter((p) => (budget -= p.text.length + 32) > 0)
      .map(({ id, text }) => ({ id, text })),
  };
  const changes = [];
  const add = (change) => changes.push({ ...change, id: 'change-' + changes.length });
  const names = existingSkillNames(data.skills);
  const present = new Set(words(evidence));
  for (const item of ai.additions || []) {
    if (item.kind !== 'skill') continue;
    const existing = alreadyListed(item.text, names) || alreadyListed(item.text, match.mentioned);
    if (
      !existing &&
      !alreadyListed(item.text, match.notFound) &&
      !present.has(item.text.toLowerCase())
    ) {
      match.notFound.push(item.text);
    }
  }
  for (const skill of match.notFound) {
    const quote =
      ai.additions?.find((a) => gapSkillKey(a.text) === gapSkillKey(skill))?.quote ||
      skillSourceLine(skill, jdLines) ||
      'Detected in the job description';
    if (!alreadyListed(skill, names)) add({ kind: 'skill', text: skill, quote });
  }
  for (const row of ai.additions || []) {
    if (
      row.kind === 'qualification' &&
      !changes.some((c) => c.text.toLowerCase() === row.text.toLowerCase())
    )
      add({ kind: 'qualification', text: row.text, quote: row.quote });
  }
  if (ai.summary && ai.summary !== data.summary)
    add({ kind: 'summary', text: ai.summary, original: data.summary || '' });
  for (const edit of ai.edits || []) {
    const point = points.find((p) => p.id === edit.id);
    if (point)
      add({
        kind: 'bullet',
        point,
        original: point.text,
        text: edit.text,
        location:
          data[point.section][point.i].company || data[point.section][point.i].name || point.section,
      });
  }
  return {
    shortened: excerpt !== jobDescription,
    request,
    changes,
    match,
    jdLines,
    sort,
    role: ai.role,
    company: ai.company,
  };
}

export function assembleQuick(original, plan, selected, rank = true) {
  const data = structuredClone(original);
  if (!Array.isArray(data.sections))
    data.sections = Object.keys(data)
      .filter((k) => ['summary', 'experience', 'projects', 'education', 'skills'].includes(k))
      .map((key) => ({ key, title: key[0].toUpperCase() + key.slice(1) }));
  const { sort } = plan;
  const accepted = plan.changes.filter((c) => selected.has(c.id));
  const ensure = (key, title, custom = false) => {
    if (!data.sections.some((s) => s.key === key)) {
      const section = { key, title, isCustom: custom, ...(custom ? { type: 'text' } : {}) };
      if (key === 'summary') data.sections.unshift(section);
      else data.sections.push(section);
    }
  };
  for (const c of accepted) {
    if (c.kind === 'summary') {
      ensure('summary', 'Professional Summary');
      data.summary = c.text;
    }
    if (c.kind === 'bullet') {
      const { section, i, j } = c.point;
      if (data[section][i].description[j] === c.original) data[section][i].description[j] = c.text;
    }
  }
  if (rank) {
    if (Array.isArray(data.projects)) data.projects = sort(data.projects, join);
    for (const e of [...list(data.projects), ...list(data.experience)]) {
      if (Array.isArray(e?.description)) e.description = sort(e.description, pointText);
    }
    if (Array.isArray(data.skills)) {
      for (const group of data.skills)
        if (Array.isArray(group?.items)) group.items = sort(group.items, pointText);
      data.skills = sort(data.skills, skillText);
    }
  }
  const skills = accepted.filter((c) => c.kind === 'skill');
  if (skills.length) {
    ensure('skills', 'Skills');
    data.skills = [
      {
        id: crypto.randomUUID(),
        category: 'Additional skills',
        items: skills.map((c) => ({ name: c.text, id: crypto.randomUUID() })),
      },
      ...list(data.skills),
    ];
  }
  const other = accepted.filter((c) => c.kind === 'qualification');
  if (other.length) {
    const key = 'custom_' + crypto.randomUUID();
    ensure(key, 'Additional qualifications', true);
    data[key] = other.map((c) => c.text).join('\n');
  }
  return data;
}

export function quickTitle(data, plan) {
  const p = data.personalInfo || data.personalDetails || {};
  const name = p.name || [p.firstName, p.lastName].filter(Boolean).join(' ');
  return (
    [name || 'Resume', plan.role, plan.company].filter(Boolean).join(' - ').slice(0, 116) +
    (plan.role || plan.company ? '' : ' - Tailored')
  );
}
