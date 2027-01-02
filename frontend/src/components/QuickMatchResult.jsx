import React from 'react';
import { matchCounts } from '../utils/roleFocus.js';

export function QuickMatchResult({match, compact=false}) {
  const {found,total}=matchCounts(match);
  if(!total) return <p className="text-xs leading-relaxed text-slate-600">No recognized job terms. Review the responsibilities below and compare them with your own work.</p>;
  const terms=match.directTerms || match.mentioned;
  const gaps=match.notFound.filter(term=>!match.related?.some(row=>row.term===term));
  return <div className="space-y-2 text-xs leading-relaxed break-words">
    <h3 className="text-sm font-semibold text-slate-900">{found} of {total} {match.options ? 'job requirements matched by wording' : 'detected job terms appear in the resume'}</h3>
    {terms.length>0 && <div className="flex flex-wrap gap-1.5">
      {terms.map(term=><span key={term} className="max-w-full rounded-md bg-emerald-50 text-emerald-900 px-2 py-1">✓ {term}</span>)}
    </div>}
    {match.options?.map((group,i)=><details key={i}>
      <summary className="cursor-pointer font-medium text-slate-700">
        {group.matched.length ? 'One option is enough · matched '+group.matched.join(', ') : 'Review one of these options · '+group.other.join(', ')}
      </summary>
      <p className="mt-1 text-slate-600">{group.quote}</p>
    </details>)}
    {match.related?.map(row=><details key={row.term} open={!compact} className="rounded-lg bg-blue-50 px-3 py-2 text-blue-950">
      <summary className="cursor-pointer font-semibold">Related experience · {row.term}</summary>
      <p className="pt-1">{row.text}</p>
      <p className="pt-1">Check whether this example demonstrates the requested skill.</p>
    </details>)}
    {gaps.length>0 && <div className="flex flex-wrap gap-1.5">
      {gaps.map(term=><span key={term} className="max-w-full rounded-md bg-amber-50 text-amber-950 px-2 py-1">Check · {term}</span>)}
    </div>}
    <p className="text-slate-600">This checks wording in the original resume. Related evidence needs review. Only add skills you can demonstrate.</p>
  </div>;
}
