import { quickMatch, skillSourceLine } from './quickMatch.js';

// A job's tasks matter more than its location, technology examples or company description.
const admin =
  /^(?:about the (?:job|role)|advantages of |benefits\b|payment\b|to get started\b|you(?:'ll| will) receive|projects are paid|choose which projects|work on your own schedule|this (?:job|position) is only available|those located outside|paypal\b|we will never ask|some contributors\b|our platform offers|this is an independent contractor)/i;
const alternative = /\b(?:at least one|any one|one (?:of|or more)|either)\b/i;
const categories = [
  [/\b(?:seo|search engine optimi[sz]ation|organic traffic)\b/i, /\b(?:seo|organic (?:traffic|search)|keyword research|search rankings?)\b/i],
  [/\b(?:customer support|ticket triage|help desk)\b/i, /\b(?:triaged|resolved|escalated|tickets?|help desk|customer support)\b/i],
  [/\b(?:product discovery|user research|usability testing)\b/i, /\b(?:interviewed users|user interviews?|usability|user research|prototypes?)\b/i],
  [/\b(?:financial reporting|reconciliation|bookkeeping)\b/i, /\b(?:reconcil\w*|ledger|financial statements?|balance sheets?)\b/i],
  [/\b(?:inventory|procurement|supply chain)\b/i, /\b(?:inventory|stock levels?|purchase orders?|vendors?|procurement)\b/i],
  [/\b(?:recruitment|talent acquisition)\b/i, /\b(?:recruit\w*|screened candidates|sourced candidates|hiring)\b/i],
  [/\b(?:prompts?|prompting)\b/i, /\b(?:prompts?|prompting|few[- ]shot|zero[- ]shot)\b/i],
  [/\b(?:hallucinations?|inconsistencies|evaluate outputs|test llm outputs)\b/i,
   /\b(?:hallucinations?|inconsistencies|citations?|grounding|evaluat(?:e|ed|ion)|factual accuracy)\b/i],
  [
    /\b(?:unit tests?|tests?|testing|verifiers?)\b/i,
    /\b(?:test(?:s|ing|ed)?|junit|pytest|regression|verifiers?)\b/i,
  ],
  [
    /\b(?:evaluate|evaluation|accuracy|verifiers?|model trajectories|ai-generated)\b/i,
    /\b(?:evaluation|evaluat(?:e|ed)|validation|validated|verifi(?:ed|cation)|hallucinations?|grounding|grounded)\b/i,
  ],
  [
    /\b(?:feedback|code review|reviewers?)\b/i,
    /\b(?:review|feedback|human.in.the.loop|humanintheloop|approve|reject)\b/i,
  ],
  [
    /\b(?:debugging|bugs?|edge cases?)\b/i,
    /\b(?:profil(?:ed|ing)|diagnostics?|debug(?:ging|ged)?|edge cases?|input validation|bugs?)\b/i,
  ],
  [
    /\b(?:coding problems?|problem.solving|algorithms?)\b/i,
    /\b(?:leetcode|algorithms?|data structures|coding problems?|competitive programming)\b/i,
  ],
  [
    /\b(?:performance|latency|optimi[sz]\w*)\b/i,
    /\b(?:latency|profiling|performance|runtime|throughput)\b/i,
  ],
  [
    /\b(?:data analysis|analy[sz]e data|visualization)\b/i,
    /\b(?:data analysis|pandas|sql|tableau|dashboards?|visualization)\b/i,
  ],
  [/\b(?:client|customer)\b/i, /\b(?:client|customer|stakeholder)s?\b/i],
];
const evidencePatterns = [
  ['LLM evaluation', /\b(?:compared|evaluated|assessed|tested|scored)\b.{0,55}\b(?:llms?|model outputs?|generated responses?)\b.{0,85}\b(?:test set|labelled|labeled|accuracy|benchmark|rubric|ground truth)\b/i],
  ['Prompt engineering', /\b(?:designed|tested|refined|optimised|optimized|iterated on)\b.{0,50}\bprompts?\b/i],
  ['User research', /\b(?:interviewed (?:\d+ )?users|conducted user interviews)\b/i],
  ['Ticket triage', /\b(?:prioriti[sz]ed|triaged|routed)\b.{0,40}\btickets?\b/i],
  ['Bank reconciliation', /\b(?:matched|reconciled)\b.{0,60}\bbank statements?\b/i],
];

export function matchCounts(match) {
  if (!match.options) return {found:match.mentioned.length, total:match.total};
  return {
    found:match.directTerms.length + match.options.filter(o=>o.matched.length).length,
    total:match.directTerms.length + match.notFound.length + match.options.length
  };
}
export function focusPosting(lines, evidence) {
  const useful = lines.map((s) => s.replace(/^[\s*•#-]+/, '').trim()).filter((s) => s && !admin.test(s));
  const examples = [];
  const seenChoices = new Set();
  const choices = [],
    direct = [];

  for (const line of useful) {
    if (
      /\b(?:tasks|activities|projects) such as\b/i.test(line) &&
      !/\b(?:must|required|essential)\b/i.test(line)
    ) {
      examples.push(line);
      continue;
    }
    // A separate explicit requirement takes precedence over an example list.
    // Split "React or Angular and SQL" without breaking "A and B" in prose.
    const grouped = line
      .replace(/\s+and\s+(?=either\b|at least one\b)/gi, ';')
      .replace(/(\bor\s+[^;,]{1,45}?)\s+and\s+(?=[a-z][\w.+#-]*)/gi, '$1;');
    for (const clause of grouped.split(
      /;|,?\s+(?:and|plus)\s+(?=(?:must|proficien|experience|knowledge|familiar|strong|expertise|skills? in))/i,
    )) {
      if (
        !alternative.test(clause) &&
        !(/\bor\b/i.test(clause) && clause.length < 150 && !/\band\b/i.test(clause))
      ) {
        direct.push(clause);
        continue;
      }
      const group = quickMatch(evidence, clause);
      if (group.total < 2 && (!alternative.test(clause) || !/\bor\b|,|\//i.test(clause))) {
        direct.push(clause);
        continue;
      }
      const key = clause.toLowerCase().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
      if (seenChoices.has(key)) continue;
      seenChoices.add(key);
      choices.push({ quote: clause, matched: group.mentioned, other: group.notFound });
    }
  }
  if (!direct.length) direct.push(...examples);
  const match = quickMatch(evidence, [...direct, ...choices.map((c) => c.quote)].join(' '));
  const directText = direct.join(" ");
  const optional = (term) =>
    choices.some(
      (group) =>
        skillSourceLine(term.toLowerCase(), [group.quote]) || skillSourceLine(term, [group.quote]),
    ) &&
    !skillSourceLine(term, [directText]) &&
    !skillSourceLine(term.toLowerCase(), [directText]);
  match.notFound = match.notFound.filter((term) => !optional(term));
  // Show related evidence for review. It must not manufacture a skill or
  // make a rewrite eligible when it lacks literal support.
  const related = [];
  for (const [term,pattern] of evidencePatterns) {
    if (!match.notFound.includes(term)) continue;
    const line = evidence.split(/[\n•]|(?<=[.!?])\s+/).find(s => !/@|https?:|\d{8,}/i.test(s) && pattern.test(s));
    if (line) related.push({term, text:line.trim().slice(0,260)});
  }
  if (related.length) match.related = related;
  const options = choices.filter(g => g.matched.length + g.other.length > 1);
  if (options.length) {
    match.options = options;
    match.directTerms = match.mentioned.filter(term => !optional(term));
  }
  match.total = match.mentioned.length + match.notFound.length;
  const responsibilities = direct.filter((t) =>
    /^(?:build|create|design|develop|write|evaluate|identify|provide|test|maintain|implement|analy[sz]e|lead|manage|support|review|optimi[sz]e|debug|collaborate)\b/i.test(
      t,
    ),
  );
  const core = responsibilities.length ? responsibilities.join(' ') : direct.join(' ');
  const active = categories.filter(([need]) => need.test(directText)).map(([need, proof]) => [need.test(core) ? 6 : 3, proof]);
  const weight = (text) =>
    active.reduce((n, [points, proof]) => n + (proof.test(text) ? points : 0), 0);
  return { direct, useful, choices, optional, match, weight, core };
}
