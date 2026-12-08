import React,{useMemo,useState} from 'react';
import {Sparkles,Loader2,Target,AlertCircle,Check,Undo2,RotateCcw} from 'lucide-react';
import {useResumeStore} from '../store/useResumeStore';
import {quickMatch,resumeEvidence} from '../utils/quickMatch.js';
import {QuickMatchResult} from '../components/QuickMatchResult';
import FeedbackPanel from '../components/FeedbackPanel';

const rank=p=>p.priority==='high'?2:p.priority==='medium'?1:0;
const label={modify:'Replace',remove:'Remove',add:'Add',keep:'Keep'};
const box='rounded-xl border border-zinc-200 bg-white p-3 space-y-2';
function PointCard({point,applied,skipped,onApply,onSkip,disabled,draft,onDraft}){
 const {selected=0,edits={},confirmed={}}=draft||{};
 const setSelected=v=>onDraft(old=>({...old,selected:v}));
 const setEdits=fn=>onDraft(old=>({...old,edits:fn(old.edits||{})}));
 const setConfirmed=fn=>onDraft(old=>({...old,confirmed:fn(old.confirmed||{})}));
 const value=edits[selected]??point.options[selected]?.text??'';
 const action=point.action;
 const conditional=point.options[selected]?.requiresConfirmation===true;
 const unresolved=conditional&&/\[[^\]]*\]|\[|\]/.test(value);
 const ready=!conditional||(!unresolved&&confirmed[selected]===true);
 return <article className={box}>
   <div className="flex items-center justify-between gap-2 text-[11px]">
     <span className="font-semibold text-zinc-700">{label[action]}{point.priority==='high'?' · High priority':''}</span>
     {applied?<span className="text-emerald-700 font-semibold flex gap-1 items-center"><Check size={12}/> Applied</span>:skipped?<span className="text-zinc-500">Skipped</span>:null}
   </div>
   {point.original&&<div><p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Original {point.kind==='bullet'?'point '+(point.bulletIndex+1):''}</p><p className="text-xs leading-relaxed text-zinc-700 whitespace-pre-wrap break-words">{point.original}</p></div>}
   {point.kind==='bulletAdd'&&point.source&&<div className="bg-zinc-50 rounded-md p-2 text-xs"><strong>Existing evidence:</strong> {point.source}</div>}
   {point.jdQuote&&<p className="text-[11px] text-sky-800 break-words"><strong>JD:</strong> {point.jdQuote}</p>}
   <p className="text-xs text-zinc-600 leading-relaxed break-words">{point.reason}</p>
   {['modify','add'].includes(action)&&point.options.map((option,i)=><div key={i} className={'rounded-lg border p-2 '+(selected===i?'border-cyan-500 bg-cyan-50/30':'border-zinc-200')}>
     <label className="flex gap-2 items-center text-xs font-semibold"><input type="radio" checked={selected===i} onChange={()=>setSelected(i)} disabled={applied||disabled}/>{option.requiresConfirmation?(action==='add'?(point.basis==='quality'?'Complete missing details · Confirm if true':'New JD-matched content · Confirm if true'):'Impact idea · Confirm your facts'):i===0?'Option 1 · Recommended':'Option 2 · Alternative'}</label>
     <textarea aria-label={'Option '+(i+1)+' wording'} rows={point.kind==='text'?5:point.kind==='skill'?1:3} className="mt-2 w-full rounded-md border border-zinc-200 bg-white p-2 text-base sm:text-xs leading-relaxed text-zinc-900" value={edits[i]??option.text} onFocus={()=>setSelected(i)} onChange={e=>{setEdits(old=>({...old,[i]:e.target.value}));setConfirmed(old=>({...old,[i]:false}));}} disabled={applied||disabled}/>
     {option.reason&&<p className="mt-1 text-[11px] text-zinc-500">{option.reason}</p>}
     {option.requiresConfirmation&&<div className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-900 space-y-2"><p>This suggestion is not established by your resume. Add it only if it reflects your actual experience. Complete any bracketed fields or edit the wording.</p><label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5" checked={confirmed[i]===true} disabled={applied||disabled||/\[|\]/.test(edits[i]??option.text)} onChange={e=>{setSelected(i);setConfirmed(old=>({...old,[i]:e.target.checked}));}}/>I confirm that this wording accurately describes my experience.</label></div>}
   </div>)}
   {action!=='keep'&&!applied&&<div className="flex gap-2">
    <button type="button" disabled={disabled||!ready||(action!=='remove'&&!value.trim())} onClick={()=>onApply(point,value,selected,confirmed[selected]===true)} className={'flex-1 rounded-lg px-3 min-h-[44px] py-2 text-xs font-semibold disabled:opacity-50 '+(action==='remove'?'border border-red-200 text-red-700 hover:bg-red-50':'bg-cyan-700 text-white hover:bg-cyan-800')}>{action==='modify'?'Replace with option '+(selected+1):action==='add'?'Add selected option':'Remove point'}</button>
    <button type="button" disabled={disabled} onClick={()=>onSkip(point.id)} className="rounded-lg border border-zinc-200 px-3 min-h-[44px] py-2 text-xs font-semibold text-zinc-600 disabled:opacity-50">{skipped?'Restore':'Skip'}</button>
   </div>}
 </article>;
}

export const AnalysisPanel=()=>{
 const jd=useResumeStore(s=>s.targetJD),setJD=useResumeStore(s=>s.setTargetJD);
 const resume=useResumeStore(s=>s.activeResume?.resumeData);
 const evidence=useMemo(()=>resumeEvidence(resume),[resume]);
 const match=useMemo(()=>quickMatch(evidence,jd),[evidence,jd]);
 const loading=useResumeStore(s=>s.isTailoring),importing=useResumeStore(s=>s.isImporting);
 const error=useResumeStore(s=>s.reviewError),result=useResumeStore(s=>s.generatedBullets),session=useResumeStore(s=>s.reviewSession);
 const generate=useResumeStore(s=>s.generateRecommendations),reset=useResumeStore(s=>s.clearGeneratedBullets);
 const apply=useResumeStore(s=>s.applyReviewChange),undo=useResumeStore(s=>s.undoReviewChange),skip=useResumeStore(s=>s.toggleReviewDismissed);
 const [filter,setFilter]=useState('pending'),[localError,setLocalError]=useState(''),[revision,setRevision]=useState(0);
 const [drafts,setDrafts]=useState({});
 const updateDraft=(id,fn)=>setDrafts(old=>({...old,[id]:fn(old[id]||{})}));
 const items=result?.items||[];
 const applied=new Set(session?.history?.map(h=>h.id)||[]),skipped=new Set(session?.dismissed||[]);
 const pending=items.filter(p=>p.action!=='keep'&&!applied.has(p.id)&&!skipped.has(p.id)).length;
 const kept=items.filter(p=>p.action==='keep').length;
 const additions=items.filter(p=>p.action==='add'&&!applied.has(p.id)&&!skipped.has(p.id)).length;
 const jobReview=result?.jobReview;
 const initialMissing=jobReview?.requirements?.filter(r=>r.status==='not_shown').length||0;
 const groups=useMemo(()=>{
   const map=new Map();
   for(const p of items){
     const key=['skill','skillAdd'].includes(p.kind)?'skills:'+p.category:p.sectionKey+':'+(p.itemIndex??'text');
     const group=map.get(key)||{key,title:p.sectionTitle||(['skill','skillAdd'].includes(p.kind)?'Skills':p.sectionKey),subtitle:p.itemTitle||p.category,items:[]};
     group.items.push(p);map.set(key,group);
   }
   return [...map.values()];
 },[items]);
 const visible=p=>filter==='all'||(filter==='kept'?p.action==='keep':filter==='skipped'?skipped.has(p.id):filter==='applied'?applied.has(p.id):filter==='additions'?p.action==='add'&&!applied.has(p.id)&&!skipped.has(p.id):p.action!=='keep'&&!applied.has(p.id)&&!skipped.has(p.id));
 const start=async()=>{setLocalError('');setFilter('pending');setRevision(v=>v+1);setDrafts({});await generate(jd);};
 const onApply=(p,value,optionIndex,confirmed)=>{
   const r=apply({...p,value,optionIndex,confirmed});
   setLocalError(r.ok?'':r.message);
 };
 return <div className="h-full flex flex-col bg-[#fbfdff] font-sans">
   <header className="shrink-0 border-b border-zinc-200 bg-white p-3">
     <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold flex items-center gap-2 text-zinc-900"><Sparkles size={17} className="text-cyan-700"/> AI Resume Tailor</h2>
     {result&&<button type="button" onClick={()=>{reset();setDrafts({});setLocalError('');setFilter('pending');}} disabled={loading} className="flex items-center gap-1 text-xs font-semibold text-zinc-600"><RotateCcw size={13}/> New review</button>}</div>
     <p className="mt-1 text-xs text-zinc-500">Better points for your target job. You decide what changes.</p>
   </header>
   {(localError||error)&&<div role="alert" className="shrink-0 flex gap-2 bg-red-50 border-b border-red-100 p-3 text-xs text-red-800"><AlertCircle size={15}/><span>{localError||error}</span></div>}
   <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 space-y-3 pb-16">
     {error&&!loading&&<FeedbackPanel source="ai_error" initialCategory="ai_quality" label="Report an AI problem" question="What went wrong with the review?"/>}
     {!result&&<>
       <label htmlFor="target-jd" className="flex items-center gap-2 text-xs font-semibold"><Target size={14}/> Target job description</label>
       <textarea id="target-jd" value={jd} onChange={e=>setJD(e.target.value)} disabled={loading} maxLength={30000} rows={11} placeholder="Paste the full job description…" className="w-full rounded-xl border border-zinc-200 bg-white p-3 text-base sm:text-sm leading-relaxed"/>
       <p className="text-right text-[11px] text-zinc-500">{jd.length.toLocaleString()} / 30,000</p>
       {jd.trim().length>=20&&match.total>0&&<details className={box}><summary className="cursor-pointer text-xs font-semibold text-slate-700">Instant technical match · {match.mentioned.length}/{match.total} terms found</summary><div className="mt-2"><QuickMatchResult match={match}/></div></details>}
       <button type="button" onClick={start} disabled={loading||importing||jd.trim().length<20} className="w-full rounded-xl bg-cyan-700 text-white font-semibold py-3 text-sm flex justify-center gap-2 items-center disabled:opacity-50">{loading?<Loader2 size={16} className="animate-spin"/>:<Sparkles size={16}/>} {loading?'Reviewing and verifying…':'Tailor for this job'}</button>
       <div role="status" className={box+' text-xs text-zinc-600 leading-relaxed'}>{loading?'The AI is reviewing wording against your actual evidence and checking the proposed improvements. You can still view your resume. No changes will be made until you choose them.':'Find missing JD skills and responsibilities, get new achievement suggestions and improve existing wording. Confirm new facts before adding them. Your resume stays editable throughout.'}</div>
     </>}
     {result&&<>
       <div className={box}>
        <div className="flex justify-between items-center"><h3 className="text-sm font-bold">Review complete</h3><button type="button" disabled={!applied.size||importing||loading} onClick={()=>{const r=undo();setLocalError(r.ok?'':r.message);}} className="flex gap-1 items-center text-xs text-zinc-600 disabled:opacity-40"><Undo2 size={14}/> Undo last</button></div>
        <div className="grid grid-cols-3 gap-1 text-center">{[[result.reviewedPointCount,'Reviewed'],[pending,'Pending'],[applied.size,'Applied']].map(([v,l])=><div key={l} className="bg-zinc-50 rounded-md py-2"><div className="text-lg font-bold">{v}</div><div className="text-[10px] text-zinc-500">{l}</div></div>)}</div>
        <p className="text-[11px] text-zinc-600">{kept} original points retained. Pending includes rewrites and {additions} new content suggestions. Confirm any new facts before applying. Apply an option to update the editor and PDF preview.</p>
        <details><summary className="text-xs text-zinc-600 cursor-pointer">View target JD</summary><p className="text-xs text-zinc-600 mt-2 whitespace-pre-wrap max-h-48 overflow-y-auto">{jd}</p></details>
       </div>
       {jobReview&&<div className={box}>
        <div className="flex justify-between gap-2 items-center"><h3 className="text-sm font-bold">Job fit &amp; missing requirements</h3><span className="shrink-0 text-[11px] font-semibold text-amber-800">{initialMissing} gaps at review</span></div>
        {(jobReview.notices||[]).map((n,i)=><p key={i} className={'rounded-md p-2 text-xs leading-relaxed '+(n.kind==='eligibility'?'bg-amber-50 text-amber-900':'bg-zinc-50 text-zinc-700')}>{n.message}</p>)}
        {(jobReview.requirements||[]).map((r,i)=><div key={i} className="border-b border-zinc-100 py-1.5 text-xs"><span className={'font-semibold '+(r.status==='mentioned'?'text-emerald-700':'text-amber-800')}>{r.status==='mentioned'?'Evidence mentioned':r.status==='not_shown'?'Not shown':'Confirm requirement'}</span><p className="mt-1 break-words">{r.quote}</p></div>)}
        <p className="text-[10px] text-zinc-500">This is the initial JD evidence review, not a guaranteed ATS score or eligibility decision. Start a new review after applying changes to reassess.</p>
       </div>}
       {(applied.size>0||pending===0)&&<FeedbackPanel source="ai_review" prompt question="Were the AI suggestions useful?"/>}
       <nav aria-label="Recommendation filters" className="sticky top-0 z-10 rounded-lg border bg-white p-1 flex flex-wrap gap-1">
        {[['pending','Pending '+pending],['additions','New additions '+additions],['all','All'],['kept','Kept '+kept],['skipped','Skipped '+skipped.size],['applied','Applied '+applied.size]].map(([id,t])=><button key={id} type="button" aria-pressed={filter===id} onClick={()=>setFilter(id)} className={'flex-1 rounded-md px-2 py-2 text-[11px] font-semibold whitespace-nowrap '+(filter===id?'bg-zinc-900 text-white':'text-zinc-600 hover:bg-zinc-50')}>{t}</button>)}
       </nav>
       {!items.some(visible)&&<p className={box+' text-xs text-zinc-600'}>{filter==='pending'?'No pending suggestions. Check the job requirements and quality notes above. A zero-change review does not guarantee a perfect match.':'No points in this view.'}</p>}
       {(filter==='pending'?[...groups].sort((a,b)=>Math.max(0,...b.items.filter(visible).map(rank))-Math.max(0,...a.items.filter(visible).map(rank))):groups).map(g=>{
        const list=g.items.filter(visible);if(!list.length)return null;
        if(filter==='pending')list.sort((a,b)=>rank(b)-rank(a));
        return <section key={g.key} className="space-y-2"><div className="border-b border-zinc-200 pb-1"><h3 className="text-xs font-bold text-zinc-800">{g.title}</h3>{g.subtitle&&<p className="text-[11px] text-zinc-500 break-words">{g.subtitle}</p>}</div>
          {list.map(p=><PointCard key={revision+':'+p.id} point={p} applied={applied.has(p.id)} skipped={skipped.has(p.id)} onApply={onApply} onSkip={skip} disabled={loading||importing} draft={drafts[p.id]} onDraft={fn=>updateDraft(p.id,fn)}/>)}
        </section>;
       })}
     </>}
   </div>
 </div>;
};
