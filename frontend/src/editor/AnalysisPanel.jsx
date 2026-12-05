import React, { useMemo, useState } from 'react';
import { Sparkles, Loader2, RotateCcw, Check, Undo2, ChevronDown, Target, AlertCircle } from 'lucide-react';
import { useResumeStore } from '../store/useResumeStore';
import { EvidenceCoach } from './EvidenceCoach';

const labels={keep:'Keep',modify:'Improve',remove:'Remove',add:'Add'};
const styles={keep:'bg-emerald-50 text-emerald-700',modify:'bg-amber-50 text-amber-800',remove:'bg-red-50 text-red-700',add:'bg-sky-50 text-sky-800'};
const badge=(action,withheld)=>withheld?'bg-zinc-100 text-zinc-600':styles[action];
const rank=item=>({high:3,medium:2,low:1})[item.priority]||0;
const fitLabel={demonstrated:'Demonstrated in resume',transferable:'Related experience',listed:'Mentioned / listed',unclear:'Evidence unclear'};
const inputClass='w-full rounded-lg border border-zinc-200 bg-white p-2.5 text-sm leading-relaxed text-zinc-900 focus:outline-none focus:ring-2 focus:ring-sky-200';

function Recommendation({item,applied,dismissed,edited,setEdited,apply,skip,requirements}) {
  const withheld=item.qualityStatus==='withheld';
  const actionable=item.action!=='keep';
  const ids=item.requirementIds||[];
  const related=requirements.filter(r=>ids.includes(r.id));
  return <article className="rounded-xl border border-zinc-200 bg-white p-3 space-y-2.5">
    <div className="flex items-center justify-between gap-2">
      <span className={'rounded-md px-2 py-1 text-[11px] font-semibold '+badge(item.action,withheld)}>{withheld?'Retained · quality check':labels[item.action]}</span>
      {item.priority==="high"&&!applied&&<span className="text-[10px] font-semibold text-sky-800">High priority</span>}{applied&&<span className="flex items-center gap-1 text-xs font-semibold text-emerald-700"><Check size={12}/> Applied</span>}{dismissed&&!applied&&<span className="text-xs text-zinc-500">Skipped</span>}
    </div>
    {item.original&&<div><p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Original</p><p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-zinc-800 break-words">{item.original}</p></div>}
    {['modify','add'].includes(item.action)&&<div>
      <label htmlFor={'recommend-'+item.id} className="text-[10px] font-semibold uppercase tracking-wide text-sky-800">Suggested wording · editable</label>
      <textarea id={'recommend-'+item.id} className={inputClass+' mt-1'} rows={item.kind==='skill'||item.kind==='skillAdd'?2:4} value={edited??item.text} onChange={e=>setEdited(e.target.value)} disabled={applied}/>
    </div>}
    {item.evidence&&<div className="rounded-md bg-zinc-50 p-2"><p className="text-[10px] font-semibold text-zinc-500">Source evidence</p><p className="mt-1 text-xs text-zinc-700 break-words">{item.evidence}</p></div>}
    {related.length>0&&<div className="flex flex-wrap gap-1">{related.map(r=><span key={r.id} className="max-w-full break-words rounded-md bg-sky-50 px-2 py-1 text-[11px] text-sky-800">{r.quote}{r.priority==='required'?' · required':''}</span>)}</div>}
    {item.reason&&<p className="text-xs leading-relaxed text-zinc-600 break-words">{item.reason}</p>}
    {item.verificationReason&&item.verificationReason!==item.reason&&<p className="text-[11px] text-zinc-500"><strong>Quality check:</strong> {item.verificationReason}</p>}
    {actionable&&<div className="flex gap-2"><button type="button" disabled={applied} onClick={apply} className={'w-full rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 '+(item.action==='remove'?'border border-red-200 text-red-700 hover:bg-red-50':'bg-cyan-700 text-white hover:bg-cyan-800')}>{applied?'Applied':item.action==='remove'?'Remove this point':item.action==='add'?'Add to resume':'Apply improvement'}</button>{!applied&&<button type="button" onClick={skip} className="shrink-0 rounded-lg border border-zinc-200 px-2 py-2 text-xs font-medium text-zinc-600">{dismissed?'Restore':'Skip'}</button>}</div>}
  </article>;
}

export const AnalysisPanel=()=>{
  const generated=useResumeStore(s=>s.generatedBullets);
  const session=useResumeStore(s=>s.reviewSession);
  const loading=useResumeStore(s=>s.isTailoring);
  const reviewError=useResumeStore(s=>s.reviewError);
  const jd=useResumeStore(s=>s.targetJD);
  const setJD=useResumeStore(s=>s.setTargetJD);
  const generate=useResumeStore(s=>s.generateBulletOptions);
  const reset=useResumeStore(s=>s.clearGeneratedBullets);
  const apply=useResumeStore(s=>s.applyReviewChange);
  const undo=useResumeStore(s=>s.undoReviewChange);
  const toggleSkipped=useResumeStore(s=>s.toggleReviewDismissed);
  const [filter,setFilter]=useState('changes');
  const [edited,setEdited]=useState({});
  const [error,setError]=useState('');
  const [showJD,setShowJD]=useState(false);
  const [coachId,setCoachId]=useState(null);
  const requirements=generated?.requirements||[];
  const applied=useMemo(()=>new Set(session?.history?.map(h=>h.id)||[]),[session]);
  const groups=useMemo(()=>{
    if(!generated)return [];
    const result=[];
    for(const r of generated.sectionReviews||[])result.push({id:'text-'+r.sectionKey,title:r.sectionTitle,items:[{...r,id:'text-'+r.sectionKey,kind:'text'}]});
    for(const g of generated.tailoredItems||[]){
      const prefix=g.targetSectionKey+'-'+g.itemIndex;
      const items=g.bullets.map(b=>({...b,id:prefix+'-'+b.bulletIndex,kind:'bullet',sectionKey:g.targetSectionKey,itemIndex:g.itemIndex}));
      items.push(...g.additions.map((a,i)=>({...a,id:prefix+'-add-'+i,action:'add',kind:'bulletAdd',sectionKey:g.targetSectionKey,itemIndex:g.itemIndex,evidence:a.source})));
      result.push({id:prefix,title:g.sectionKey,subtitle:g.itemTitle,items});
    }
    const skills=(generated.skillActions||[]).map(s=>({...s,id:'skill-'+s.categoryIndex+'-'+s.skillIndex,kind:'skill'}));
    skills.push(...(generated.skillAdditions||[]).map((s,i)=>({...s,id:'skill-add-'+i,kind:'skillAdd',action:'add',text:s.name})));
    if(skills.length)result.push({id:'skills',title:'Skills',items:skills});
    return result;
  },[generated]);
  const items=groups.flatMap(g=>g.items);
  const skipped=new Set(session?.dismissed||[]);
  const pending=items.filter(x=>x.action!=='keep'&&!applied.has(x.id)&&!skipped.has(x.id)).length;
  const kept=items.filter(x=>x.action==='keep').length;
  const visible=x=>filter==='all'||(filter==='kept'?x.action==='keep':filter==='skipped'?skipped.has(x.id):x.action!=='keep'&&!applied.has(x.id)&&!skipped.has(x.id));
  const start=async()=>{
    setError('');
    if(jd.trim().length<20||jd.length>30000){setError('Paste a job description between 20 and 30,000 characters.');return;}
    setEdited({});setFilter('changes');setShowJD(false);setCoachId(null);
    await generate(jd,'impact');
  };
  const onApply=item=>{
    const result=apply({...item,value:edited[item.id]??item.text});
    setError(result.ok?'':result.message);
  };
  const onUndo=()=>{const result=undo();setError(result.ok?'':result.message);};
  return <div className="h-full flex flex-col bg-[#fbfdff] font-sans">
    <header className="shrink-0 border-b border-zinc-200 bg-white p-3">
      <div className="flex items-center justify-between gap-2"><div className="flex items-center gap-2"><Sparkles size={17} className="text-cyan-700"/><h2 className="text-sm font-bold text-zinc-900">AI Resume Copilot</h2></div>
      {generated&&<button type="button" onClick={()=>{reset();setError('');setEdited({});setCoachId(null);}} className="flex items-center gap-1 rounded-lg border border-zinc-200 px-2 py-1.5 text-xs font-medium"><RotateCcw size={12}/> New review</button>}</div>
      <p className="mt-1 text-[11px] text-zinc-500">Target the job. Keep your facts. Approve every change.</p>
    </header>
    {(error||reviewError)&&<div role="alert" className="shrink-0 flex gap-2 border-b border-red-100 bg-red-50 p-3 text-xs text-red-800"><AlertCircle size={15} className="shrink-0"/><span>{error||reviewError}</span></div>}
    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 space-y-4 pb-20">
      {!generated&&<div className="space-y-3">
        <label htmlFor="target-jd" className="flex gap-1.5 items-center text-xs font-semibold text-zinc-800"><Target size={14}/> Target job description</label>
        <textarea id="target-jd" value={jd} onChange={e=>setJD(e.target.value)} maxLength={30000} disabled={loading} rows={11} placeholder="Paste the full job description, including responsibilities and requirements." className={inputClass}/>
        <p className="text-right text-[11px] text-zinc-500">{jd.length.toLocaleString()} / 30,000</p>
        <button type="button" onClick={start} disabled={loading||jd.trim().length<20} className="w-full rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white font-semibold text-sm py-3 flex items-center justify-center gap-2 disabled:opacity-50">{loading?<Loader2 size={16} className="animate-spin"/>:<Sparkles size={16}/>} {loading?'Reviewing and checking…':'Review against this job'}</button>
        <div role="status" aria-live="polite" className="rounded-lg bg-white border border-zinc-200 p-3 text-xs leading-relaxed text-zinc-600">{loading?'Analyzing job requirements, reviewing your points, and validating suggested changes. You can keep editing; if content changes, we will ask for a fresh review.':'Reviews every supported nonempty bullet, summary and skill. Education, certifications and contact details are not rewritten. Missing evidence is a question, not an invented achievement.'}</div>
      </div>}
      {generated&&<>
        <div className="rounded-xl bg-white border border-zinc-200 p-3 space-y-3">
          <div className="flex items-center justify-between"><h3 className="text-sm font-bold">Review complete</h3><button type="button" disabled={!applied.size} onClick={onUndo} className="flex items-center gap-1 text-xs font-medium text-zinc-600 disabled:opacity-40"><Undo2 size={13}/> Undo last</button></div>
          <div className="grid grid-cols-3 gap-1 text-center">
            {[[generated.reviewedPointCount||0,'Reviewed'],[pending,'To review'],[applied.size,'Applied']].map(([v,l])=><div key={l} className="rounded-lg bg-zinc-50 py-2"><div className="text-lg font-bold text-zinc-900">{v}</div><div className="text-[10px] text-zinc-500">{l}</div></div>)}
          </div>
          {generated.quality?.withheldCount>0&&<p className="text-xs text-zinc-600">{generated.quality.withheldCount} source changes were withheld by quality checks. See “Kept” for details.</p>}
          {!generated.quality&&<p className="text-xs text-zinc-600">Legacy review engine. JD evidence links and secondary verification are unavailable.</p>}
          <button type="button" onClick={()=>setShowJD(x=>!x)} className="flex w-full items-center justify-between text-xs font-medium text-zinc-600">View target JD <ChevronDown size={14} className={showJD?'rotate-180':''}/></button>
          {showJD&&<p className="max-h-44 overflow-auto whitespace-pre-wrap text-xs leading-relaxed text-zinc-600">{jd}</p>}
        </div>
        {requirements.length>0&&<details className="rounded-xl border border-zinc-200 bg-white p-3" open>
          <summary className="cursor-pointer text-sm font-semibold">Job requirements & original evidence</summary>
          <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">AI-assessed fit based on original resume excerpts, not proof of qualification or an ATS score.</p>
          <div className="mt-3 space-y-2">{requirements.map(r=><details key={r.id} className="rounded-lg bg-zinc-50 p-2">
            <summary className="cursor-pointer text-xs font-medium text-zinc-800 break-words">{r.quote} <span className="text-[10px] text-zinc-500">· {r.priority}</span></summary>
            <p className="mt-1 text-[11px] font-medium text-zinc-700">{r.assessment?fitLabel[r.assessment.status]:'Fit assessment unavailable'}</p>
            {r.assessment?.reason&&<p className="mt-1 text-[11px] text-zinc-600 break-words">{r.assessment.reason}</p>}
            {(r.assessment?.evidence?.length?r.assessment.evidence:r.directEvidence||[]).map((e,i)=><p key={i} className="mt-1 text-[11px] text-zinc-600 break-words"><strong>{e.label||'Resume evidence'}:</strong> {e.quote}</p>)}
            {(!r.assessment||r.assessment.status!=='demonstrated')&&<button type="button" onClick={()=>setCoachId(coachId===r.id?null:r.id)} className="mt-2 text-xs font-semibold text-sky-800 underline">Supply relevant experience (if you have it)</button>}
            {coachId===r.id&&<EvidenceCoach key={r.id} requirement={r} jd={jd} onClose={()=>setCoachId(null)}/>}
          
          </details>)}</div>
        </details>}
        <nav aria-label="Recommendation filter" className="sticky top-0 z-10 grid grid-cols-2 gap-1 rounded-lg border border-zinc-200 bg-white p-1">
          {[['changes','Pending '+pending],['all','All '+items.length],['kept','Kept '+kept],['skipped','Skipped '+skipped.size]].map(([id,label])=><button key={id} type="button" aria-pressed={filter===id} onClick={()=>setFilter(id)} className={'rounded-md px-1 py-2 text-[11px] font-semibold '+(filter===id?'bg-zinc-900 text-white':'text-zinc-600 hover:bg-zinc-50')}>{label}</button>)}
        </nav>
        {!items.some(visible)&&<p className="rounded-xl border border-zinc-200 bg-white p-3 text-xs text-zinc-600">{filter==='changes'?'No pending changes. Check all reviewed points and the job requirements.':'No items in this view.'}</p>}
        {(filter==='changes'?[...groups].sort((a,b)=>Math.max(0,...b.items.filter(visible).map(rank))-Math.max(0,...a.items.filter(visible).map(rank))):groups).map(g=>{
          const list=g.items.filter(visible);
          if(filter==='changes')list.sort((a,b)=>rank(b)-rank(a));
          if(!list.length)return null;
          return <section key={g.id} className="space-y-2">
            <div className="border-b border-zinc-200 pb-2"><h3 className="text-xs font-bold text-zinc-800">{g.title}</h3>{g.subtitle&&<p className="text-[11px] text-zinc-500 break-words">{g.subtitle}</p>}</div>
            {list.map(item=><Recommendation key={item.id} item={item} applied={applied.has(item.id)} dismissed={skipped.has(item.id)} skip={()=>toggleSkipped(item.id)} edited={edited[item.id]} setEdited={v=>setEdited(old=>({...old,[item.id]:v}))} apply={()=>onApply(item)} requirements={requirements}/>)}
          </section>;
        })}
      </>}
    </div>
  </div>;
};
