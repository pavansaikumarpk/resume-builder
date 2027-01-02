import {organizeDraft,localProfile,supportedRewrite} from './resumeQuality.js';
import { focusPosting } from './roleFocus.js';
import { repairWords, cleanDraft } from './draftCleanup.js';
import { resumeEvidence, skillSourceLine } from './quickMatch.js';
import { alreadyListed, existingSkillNames, gapSkillKey } from './skillGapIdentity.js';
import { pointText, skillText, entryLines } from '../components/pdf/pdfContent.js';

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
// Preserve the full posting in review, but ignore requirements explicitly waived
// in one clause without dropping adjacent positive requirements.
function requested(line) {
  return line
    .split(/;|,?\s+but\s+|,\s*(?=no\b|[^,;]{1,60}\bnot (?:required|needed|necessary)\b)|(?<=\brequired),\s*/i)
    .filter(
      (part) =>
        !(
          /\bnot (?:needed|required|necessary)\b|\bno\b[^.;]{0,85}\b(?:needed|required|necessary)\b|\bdo(?:n't| not) (?:use|require)\b/i.test(
            part,
          ) && !/\b(?:preferred|bonus|nice to have|plus)\b/i.test(part)
        ),
    )
    .join(' ')
    .trim();
}
const join = (entry) =>
  [entry?.name, entry?.position, entry?.company, ...list(entry?.description).map(pointText)]
    .filter(Boolean)
    .join(' ');
export function analyzeJob(evidence, jd) {
  return focusPosting(lines(jd).map(requested).filter(Boolean), evidence);
}
export function quickPlan(data, jobDescription, ai = {}) {
  const jdLines = lines(jobDescription),
    evidence = resumeEvidence(data);
  const focus = analyzeJob(evidence, jobDescription);
  const { match: baseline, choices, direct: requirements } = focus;
  const positive = requirements.join(' ');
  const target = words(positive+' '+baseline.mentioned.join(' ')),
    tasks = words(focus.core);
  const calculate = (value) => {
    const relevance=focus.weight(value);
    return relevance +
    [...words(value)].reduce((sum, w) => sum + (tasks.has(w) ? 3 : target.has(w) ? 1 : 0), 0) +
    (/\d+(?:\.\d+)?%/.test(value) && relevance > 0 ? 3 : 0);
  };
  // Cache only for this draft. Rescoring every bullet on each checkbox click
  // is avoidable, and a shared cache would retain resume text across users.
  const scores = new Map();
  const score = value => {
    if (!scores.has(value)) scores.set(value, calculate(value));
    return scores.get(value);
  };
  const sort = (rows, read) =>
    rows
      .map((row) => ({ row, score: score(read(row)) }))
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.row);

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
  const names = existingSkillNames(data.skills);
  const reduced = sort(names, (x) => x)
    .sort(
      (a, b) => Number(alreadyListed(b, baseline.mentioned)) - Number(alreadyListed(a, baseline.mentioned)),
    )
    .slice(0, 26);
  const copy = structuredClone({ ...data, sections: list(data.sections) });
  // Preserve the original edit indexes while using repaired entry labels for the model.
  const originalJobs = list(copy.experience).slice();
  const repairs = cleanDraft(copy);
  const remainingJobs = new Set(list(copy.experience));
  function originFor({section, i}) {
    const entry = section === 'experience' ? originalJobs[i] : data.projects[i];
    const job = remainingJobs.has(entry);
    const label = job ? entry.company || entry.position : entry.name;
    return (job ? 'Experience' : 'Project') +
      (typeof label === 'string' && label.trim() && label.length < 100 ? ' — ' + label : '');
  }
  const context = [
    'Candidate summary: ' + repairWords(data.summary || ''),
    'Roles: ' +
      list(copy.experience)
        .map((x) => x?.position)
        .filter(Boolean)
        .join(' | '),
    'Projects: ' +
      list(copy.projects)
        .map((x) => x?.name)
        .filter(Boolean)
        .join(' | '),
    'Skills: ' + reduced.join(', '),
    'Education and other evidence: ' +
      resumeEvidence({ ...data, experience: [], projects: [], skills: [], summary: '' }),
  ]
    .join('\n')
    .slice(0, 2600);
  // Keep duties and qualifications ahead of benefits and administrative boilerplate.
  const unique = new Map();
  for (const line of [...requirements, ...choices.map(g => g.quote)]) {
    const key = line.toLowerCase().replace(/\s+/g, ' ');
    if (!unique.has(key)) unique.set(key, line);
  }
  const focused = [...unique.values()].join('\n') || jobDescription;
  let excerpt = focused;
  if (focused.length > 11000) {
    // Keep both ends for context and reserve room for requirements buried in the middle.
    const middle = focused.slice(4000, -2000);
    const duties = lines(middle).filter(line =>
      /\b(?:must|required|essential|qualifications?|responsibilities|design|test|develop|build|analy[sz]e|manage|support|evaluate|write|maintain|collaborate|deliver|review|optimi[sz]e)\b/i.test(line)
    ).map(line => line.slice(-800)).join('\n');
    excerpt = [focused.slice(0,4000), (duties || middle).slice(0,4994), focused.slice(-2000)].join('\n…\n');
  }
  const request = { jobDescription: excerpt, context, points: [] };
  const sent = new Set();
  for (const { id, text, section, i } of ordered) {
    if (request.points.length >= 24) break;
    const origin = originFor({section, i});
    const signature=JSON.stringify([section,i,text.trim()]);
    if (sent.has(signature)) continue;
    sent.add(signature);
    const improved = repairWords(text);
    request.points.push({ id, origin, text: improved.length <= 600 ? improved : text });
    if (JSON.stringify(request).length > 18300) request.points.pop();
  }

  const filteredSkills =
    names.length > 26 && reduced.some((n) => score(n) > 0)
      ? names.filter(
          (n) =>
            list(data.skills).some((g) => list(g?.items).some((x) => pointText(x) === n)) &&
            !reduced.includes(n) &&
            !skillSourceLine(n, requirements),
        )
      : [];
  const profile = localProfile(copy, focus.useful.join(' '));
  // The response changes suggestions only. Reuse the import, ordering and JD analysis.
  function refine(ai) {
    const match = {...baseline, notFound:[...baseline.notFound]};
    const changes = [];
    const add = (change) => changes.push({ ...change, id: 'change-' + changes.length });

    const present = new Set(words(evidence));
    const additions = (ai.additions || []).filter(
      (item) =>
        requested(item.quote) &&
        !focus.optional(item.text) &&
        !choices.some(
          (g) =>
            g.quote.toLowerCase().includes(item.quote.toLowerCase()) &&
            !positive.toLowerCase().includes(item.quote.toLowerCase()),
        ) &&
        !/\b(?:native|bilingual|fluen(?:cy|t)|bachelor|master.s degree|years? of experience)\b/i.test(
          item.text,
        ) &&
        (item.kind !== 'skill' ||
          skillSourceLine(item.text, requirements) ||
          positive.toLowerCase().includes(item.text.toLowerCase())),
    );
    for (const item of additions) {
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
    match.total = match.mentioned.length + match.notFound.length;
    for (const skill of match.notFound) {
      const quote =
        additions.find((a) => gapSkillKey(a.text) === gapSkillKey(skill))?.quote ||
        skillSourceLine(skill, requirements) ||
        'Detected in the job description';
      if (!alreadyListed(skill, names)) add({ kind: 'skill', text: skill, quote });
    }
    for (const row of additions) {
      if (
        row.kind === 'qualification' &&
        !evidence.toLowerCase().split('\n').includes(row.text.toLowerCase()) &&
        !changes.some((c) => c.text.toLowerCase() === row.text.toLowerCase())
      )
        add({ kind: 'qualification', text: row.text, quote: row.quote });
    }
    // Surface rewrites ahead of unverified additions.
    const suggestions = changes.splice(0);
    const supported = (text, source, summary=false) =>
      supportedRewrite(text,source,summary) &&
      !['C', 'Go'].some(
        (term) =>
          focus.optional(term) &&
          skillSourceLine(term.toLowerCase(), [text]) &&
          !skillSourceLine(term.toLowerCase(), [source]),
      );
    const summary = repairWords(ai.summary);
    const usableSummary = summary && supported(summary, evidence,true) && summary !== data.summary;
    if (usableSummary)
      add({ kind: 'summary', text: summary, original: data.summary || '' });
    for (const suggestion of ai.edits || []) {
      const edit = { ...suggestion, text: repairWords(suggestion.text) };
      const point = points.find((p) => p.id === edit.id);
      if (point && edit.text !== point.text && supported(edit.text, point.text) &&
        !changes.some(c=>c.point?.id===point.id || c.text===edit.text))
        add({
          kind: 'bullet',
          point,
          original: point.text,
          text: edit.text,
          location: originFor(point),
        });
    }
    return {
      refine,
      localOnly: !request.points.length && !data.summary?.trim?.(),
      profile,
      repairs,
      filteredSkills,
      alternatives: choices,
      shortened: focused.length > 11000,
      request,
      changes: [...changes, ...suggestions].map((c, i) => ({ ...c, id: 'change-' + i })),
      match,
      jdLines,
      score,
      sort,
      role: ai.role,
      company: ai.company,
    };
  }
  return refine(ai);
}

export function assembleQuick(original, plan, selected, rank = true, repair = true, trim = true) {
  const data = structuredClone(original);
  if (!Array.isArray(data.sections))
    data.sections = Object.keys(data)
      .filter((k) => ['summary', 'experience', 'projects', 'education', 'skills', 'certifications'].includes(k))
      .map((key) => ({ key, title: key[0].toUpperCase() + key.slice(1) }));
  data.sections = data.sections.filter(section=>section?.key);
  const { sort } = plan;
  const accepted = plan.changes.filter((c) => selected.has(c.id));
  const ensure = (key, title, custom = false) => {
    if (!data.sections.some((s) => s.key === key)) {
      const section = { key, title, isCustom: custom, ...(custom ? { type: 'text' } : {}) };
      if (key === 'summary') data.sections.unshift(section);
      else data.sections.push(section);
    }
  };
  // Keep original entry references across import repairs. Moved projects retain their
  // description array, so even a changed section or project index cannot redirect an edit.
  const originals = {experience:list(data.experience).slice(), projects:list(data.projects).slice()};
  if (repair && plan.repairs?.length) cleanDraft(data);
  // Compare the strongest original bullet on each side. Long lists, AI edits
  // and newly accepted JD keywords must not determine the section order.
  const strongest = key => list(data[key]).reduce((best, entry) =>
    entryLines(entry).reduce((top, line) => Math.max(top, plan.score(line)), best), 0);
  const projectsFirst = rank && plan.score && strongest('projects') > strongest('experience');
  const edits = new Map();
  for (const c of accepted) {
    if (c.kind === 'summary') {
      ensure('summary', 'Professional Summary');
      data.summary = c.text;
    }
    if (c.kind !== 'bullet') continue;
    const { section, i, j } = c.point;
    const lines = originals[section]?.[i]?.description;
    if (!Array.isArray(lines) || original[section]?.[i]?.description?.[j] !== c.original) continue;
    if (!edits.has(lines)) edits.set(lines, new Map());
    edits.get(lines).set(j, c.text);
  }
  // Rank only the candidate's original evidence. Model wording may change text, never order.
  if (rank && Array.isArray(data.projects)) data.projects = sort(data.projects.filter(Boolean), join);
  for (const entry of [...list(data.projects), ...list(data.experience)]) {
    const lines = entry?.description;
    if (!Array.isArray(lines)) continue;
    const replacements = edits.get(lines);
    const indices = lines.map((_,i)=>i);
    const ordered = rank ? sort(indices, i=>pointText(lines[i])) : indices;
    entry.description = ordered.map(i=>replacements?.get(i) ?? lines[i]);
  }
  if (trim && plan.filteredSkills?.length) {
    for (const g of list(data.skills))
      if (Array.isArray(g?.items))
        g.items = g.items.filter((x) => !plan.filteredSkills.includes(pointText(x)));
    data.skills = data.skills.filter((g) => !Array.isArray(g?.items) || g.items.length);
  }
  if (rank) {
    if (plan.profile && !accepted.some(c=>c.kind==='summary')) {
      ensure('summary', 'Profile');
      data.summary=plan.profile;
    }
    if (Array.isArray(data.skills)) {
      for (const group of data.skills)
        if (Array.isArray(group?.items)) group.items = sort(group.items, pointText);
      // A broad category name should not bury an explicit skill match.
      const hits = group => list(group?.items).filter(item =>
        alreadyListed(pointText(item), plan.match?.mentioned || [])).length;
      data.skills = sort(data.skills, skillText).sort((a,b) => hits(b) - hits(a));
    }
  }

  const names = existingSkillNames(data.skills);
  const skills = [];
  for (const c of accepted.filter((c) => c.kind === 'skill')) {
    const name = c.text.trim();
    if (!name || alreadyListed(name, names)) continue;
    names.push(name);
    skills.push({ name, id: crypto.randomUUID() });
  }
  if (skills.length) {
    ensure('skills', 'Skills');
    const existing = list(data.skills).find(
      (g) => g?.category === 'Additional skills' && Array.isArray(g.items),
    );
    if (existing) existing.items.push(...skills);
    else
      data.skills = [
        { id: crypto.randomUUID(), category: 'Additional skills', items: skills },
        ...list(data.skills),
      ];
  }
  const other = accepted.filter((c) => c.kind === 'qualification');
  if (other.length) {
    const existing = data.sections.find(
      (s) =>
        s.isCustom &&
        s.title === 'Additional qualifications' &&
        s.type === 'text' &&
        typeof data[s.key] === 'string',
    );
    const key = existing?.key || 'custom_' + crypto.randomUUID();
    ensure(key, 'Additional qualifications', true);
    const values = (data[key] || '').split('\n').filter(Boolean);
    for (const c of other)
      if (!values.some((v) => v.toLowerCase() === c.text.trim().toLowerCase()))
        values.push(c.text.trim());
    data[key] = values.join('\n');
  }
  if (rank) organizeDraft(data, projectsFirst);
  return data;
}

export function quickTitle(data, plan) {
  const p = data.personalInfo || data.personalDetails || {};
  const name = p.name || [p.firstName, p.lastName].filter(Boolean).join(' ');
  return (
    [name || 'Resume', plan.role, plan.company].filter(Boolean).join(' - ').slice(0, 109) +
    (plan.role || plan.company ? '' : ' - Tailored')
  );
}
