import { quickMatch, skillSourceLine } from './quickMatch.js';

// A job's tasks matter more than its location, technology examples or company description.
const admin =
  /^(?:about the (?:job|role)|advantages of |benefits\b|payment\b|to get started\b|you(?:'ll| will) receive|projects are paid|choose which projects|work on your own schedule|this (?:job|position) is only available|those located outside|paypal\b|we will never ask|some contributors\b|our platform offers|this is an independent contractor)/i;
const alternative = /\b(?:at least one|any one|one (?:of|or more)|either)\b/i;
const categories = [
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
export function focusPosting(lines, evidence) {
  const useful = lines.map((s) => s.replace(/^[\s*•#-]+/, '').trim()).filter((s) => s && !admin.test(s));
  const examples = [];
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
    for (const clause of line.split(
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
