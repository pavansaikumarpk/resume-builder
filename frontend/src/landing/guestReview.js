import { analyzeJob } from '../utils/quickResume.js';
const tokens = (s) =>
  new Set(
    s
      .toLowerCase()
      .match(/[\p{L}\d+#]{3,}/gu)
      ?.filter((w) => !stop.has(w)),
  );
const stop = new Set(
  'our and with that the job your for are you this from have has work will role using company skills experience years must team about required looking ability working into who all their can'.split(
    ' ',
  ),
);
const lines = (text) =>
  text
    .split(/[\n•]|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12)
    .slice(0, 250);

export function review(resume, jd) {
  const { match, weight } = analyzeJob(resume, jd);
  const source = lines(resume)
    .filter((s) => !/@|https?:|\d{8,}/i.test(s))
    .map((text) => ({ text, terms: tokens(text) }));
  const target = tokens(jd);
  const ranked = source
    .map(({ text, terms }) => ({ text, score: weight(text) + [...terms].filter((w) => target.has(w)).length }))
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score);
  const evidence = ranked.slice(0, 3).map((x) => x.text);
  const priority = lines(jd).filter(
    (line) =>
      /\b(?:required|must|manage|build|support|design|create|develop|analyze|coordinate|responsible|deliver|prepare|maintain|lead|write|resolve)\b/i.test(
        line,
      ) && !/(?:not required|no .* required)/i.test(line),
  );
  const words = tokens(resume);
  const gaps = priority
    .filter((line) => {
      const important = [...tokens(line)];
      return important.length > 1 && important.filter((w) => words.has(w)).length < important.length / 2;
    })
    .slice(0, 3);
  const notes = [
    'HaveResume • Application checklist',
    '',
    'Job terms present',
    match.mentioned.join(', ') || 'None detected',
    '',
    'Check these terms against your experience',
    match.notFound.filter(term => !match.related?.some(row => row.term === term)).join(', ') || 'None detected',
    '',
    ...(match.options || []).map(o=>'One option · '+o.quote),
    ...(match.related || []).map(r=>'Related experience for '+r.term+' · '+r.text),
    'Resume lines to consider moving up',
    ...evidence,
    '',
    'Revisit these job requirements',
    ...gaps,
    '',
    'Use an action, a specific task and a verifiable result. Review the wording before applying.',
  ].join('\n');
  return { ...match, evidence, gaps, notes };
}
export async function extractLocal(file) {
  if (file.size > 5 * 1024 * 1024) throw Error('Choose a PDF under 5 MB or paste the text.');
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > 10) throw Error('Choose a PDF of up to 10 pages or paste your resume.');
    let text = '';
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      text += items.map((item) => (item.str || '') + (item.hasEOL ? '\n' : ' ')).join('') + '\n';
      if (text.length > 100000) throw Error('This resume is too long. Paste the relevant text instead.');
    }
    if (text.trim().length < 20) throw Error('No selectable text found. Paste your resume instead.');
    return text.trim();
  } finally {
    await task.destroy();
  }
}
