import React from 'react';
export function QuickMatchResult({match}){
 if(!match.total)return <p className="text-xs leading-relaxed text-slate-600">No supported technical terms detected. The AI review can assess broader responsibilities and context.</p>;
 return <div className="space-y-2">
  <p className="text-sm font-semibold text-slate-900">{match.mentioned.length} of {match.total} detected technical terms appear in the resume</p>
  {match.mentioned.length>0&&<div><p className="text-[11px] font-semibold text-emerald-800 mb-1">Mentioned in your resume</p><div className="flex flex-wrap gap-1">{match.mentioned.map(t=><span key={t} className="rounded-md bg-emerald-50 px-2 py-1 text-xs text-emerald-800">{t}</span>)}</div></div>}
  {match.notFound.length>0&&<div><p className="text-[11px] font-semibold text-amber-800 mb-1">Not found in the text</p><div className="flex flex-wrap gap-1">{match.notFound.map(t=><span key={t} className="rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">{t}</span>)}</div></div>}
  <p className="text-[11px] leading-relaxed text-slate-500">This is a local keyword check, not an ATS score. Missing wording does not prove a skill gap. Add a term only if your experience supports it.</p>
 </div>;
}
