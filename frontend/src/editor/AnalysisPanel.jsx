import {matchCounts} from '../utils/roleFocus.js';
import React,{useMemo,useState} from 'react';
import {Sparkles,Loader2,Target,AlertCircle,Check,Undo2,RotateCcw} from 'lucide-react';
import {useResumeStore} from '../store/useResumeStore';
import {analyzeJob} from '../utils/quickResume.js';
import {resumeEvidence} from '../utils/quickMatch.js';
import {QuickMatchResult} from '../components/QuickMatchResult';
import FeedbackPanel from '../components/FeedbackPanel';

const rank=p=>p.priority==='high'?2:p.priority==='medium'?1:0;
const label={modify:'Replace',remove:'Remove',add:'Add',keep:'Keep'};
const box='rounded-xl border border-zinc-200 bg-white p-3 space-y-2';
function PointCard({point,applied,skipped,onApply,onSkip,disabled}){
 const [selected,setSelected]=useState(0);
 const [edits,setEdits]=useState({});
 const [confirmed,setConfirmed]=useState({});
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
   {point.kind==='bulletAdd'&&<div className="bg-zinc-50 rounded-md p-2 text-xs"><strong>Existing evidence:</strong> {point.source}</div>}
   {point.jdQuote&&<p className="text-[11px] text-sky-800 break-words"><strong>{point.matchType==='related'?'Related JD requirement:':'JD:'}</strong> {point.jdQuote}</p>}
   <p className="text-xs text-zinc-600 leading-relaxed break-words">{point.reason}</p>
   {['modify','add'].includes(action)&&point.options.map((option,i)=><div key={i} className={'rounded-lg border p-2 '+(selected===i?'border-cyan-500 bg-cyan-50/30':'border-zinc-200')}>
     <label className="flex gap-2 items-center text-xs font-semibold"><input type="radio" checked={selected===i} onChange={()=>setSelected(i)} disabled={applied||disabled}/>{point.kind==='skillAdd'?'Suggested skill · Confirm before adding':option.requiresConfirmation?'Impact idea · Confirm your facts':i===0?'Option 1 · Recommended':'Option 2 · Alternative'}</label>
     <textarea aria-label={'Option '+(i+1)+' wording'} rows={point.kind==='text'?5:['skill','skillAdd'].includes(point.kind)?1:3} className="mt-2 w-full rounded-md border border-zinc-200 bg-white p-2 text-base sm:text-xs leading-relaxed text-zinc-900" value={edits[i]??option.text} onFocus={()=>setSelected(i)} onChange={e=>{setEdits(old=>({...old,[i]:e.target.value}));setConfirmed(old=>({...old,[i]:false}));}} disabled={applied||disabled}/>
     {option.reason&&<p className="mt-1 text-[11px] text-zinc-500">{option.reason}</p>}
     {option.requiresConfirmation&&<div className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-900 space-y-2"><p>{point.kind==='skillAdd'?'Add this only if you can demonstrate the skill. You can edit the wording or skip it.':'This idea includes details not established by your resume. Replace every bracketed field with your real information, or edit the wording.'}</p><label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5" checked={confirmed[i]===true} disabled={applied||disabled||/\[|\]/.test(edits[i]??option.text)} onChange={e=>{setSelected(i);setConfirmed(old=>({...old,[i]:e.target.checked}));}}/>{point.kind==='skillAdd'?'I have this skill and can demonstrate it.':'I confirm that this wording accurately describes my experience.'}</label></div>}
   </div>)}
   {action!=='keep'&&!applied&&<div className="flex gap-2">
    <button type="button" disabled={disabled||!ready||(action!=='remove'&&!value.trim())} onClick={()=>onApply(point,value,selected,confirmed[selected]===true)} className={'flex-1 rounded-lg px-3 min-h-[44px] py-2 text-xs font-semibold disabled:opacity-50 '+(action==='remove'?'border border-red-200 text-red-700 hover:bg-red-50':'bg-cyan-700 text-white hover:bg-cyan-800')}>{action==='modify'?'Replace with option '+(selected+1):action==='add'?(point.kind==='skillAdd'?'Add skill':'Add selected option'):'Remove point'}</button>
    <button type="button" disabled={disabled} onClick={()=>onSkip(point.id)} className="rounded-lg border border-zinc-200 px-3 min-h-[44px] py-2 text-xs font-semibold text-zinc-600 disabled:opacity-50">{skipped?'Restore':'Skip'}</button>
   </div>}
 </article>;
}

export const AnalysisPanel=({setQuick})=>{
 const jd=useResumeStore(s=>s.targetJD),setJD=useResumeStore(s=>s.setTargetJD);
 const resume=useResumeStore(s=>s.activeResume?.resumeData);
 const evidence=useMemo(()=>resumeEvidence(resume),[resume]);
 const match=useMemo(()=>analyzeJob(evidence,jd).match,[evidence,jd]);
 const counts=matchCounts(match);
 const loading=useResumeStore(s=>s.isTailoring),importing=useResumeStore(s=>s.isImporting);
 const error=useResumeStore(s=>s.reviewError),result=useResumeStore(s=>s.generatedBullets),session=useResumeStore(s=>s.reviewSession);
 const generate=useResumeStore(s=>s.generateRecommendations),reset=useResumeStore(s=>s.clearGeneratedBullets);
 const apply=useResumeStore(s=>s.applyReviewChange),undo=useResumeStore(s=>s.undoReviewChange),skip=useResumeStore(s=>s.toggleReviewDismissed);
 const [filter,setFilter]=useState('pending'),[localError,setLocalError]=useState(''),[revision,setRevision]=useState(0);
 const hasDetails=Object.values(resume?.personalInfo||{}).some(Boolean)||Object.values(resume?.personalDetails||{}).some(Boolean);
 const importPdf=useResumeStore(s=>s.importResumeFromPdf);
 const [pasteHint,setPasteHint]=useState('');
 const pasteJD=async()=>{
   try{
     const text=(await navigator.clipboard.readText()).trim();
     if(!text||text.length>30000){setPasteHint('Paste a job description of up to 30,000 characters.');return}
     if(!useResumeStore.getState().targetJD){setJD(text);setPasteHint('')}
   }catch{setPasteHint('Press and hold inside the box, then choose Paste.')}
 };
 const openQuick=()=>{
   const {activeResume,documentStyle}=useResumeStore.getState();
   if(!activeResume||!evidence.trim())return setLocalError('Add resume details first.');
   setLocalError('');
   setQuick({source:activeResume,style:documentStyle,jd:jd.trim()});
 };
 const items=result?.items||[];
 const applied=new Set(session?.history?.map(h=>h.id)||[]),skipped=new Set(session?.dismissed||[]);
 const pending=items.filter(p=>p.action!=='keep'&&!applied.has(p.id)&&!skipped.has(p.id)).length;
 const kept=items.filter(p=>p.action==='keep').length;
 const skillSuggestions=items.filter(p=>p.kind==='skillAdd');
 const explicitSkills=skillSuggestions.filter(p=>p.matchType!=='related').length;
 const pendingSkills=skillSuggestions.filter(p=>!applied.has(p.id)&&!skipped.has(p.id)).length;
 const groups=useMemo(()=>{
   const map=new Map();
   for(const p of items){
     const key=['skill','skillAdd'].includes(p.kind)?p.kind+':'+(p.matchType||'')+':'+p.category:p.sectionKey+':'+(p.itemIndex??'text');
     const group=map.get(key)||{key,title:p.kind==='skillAdd'?(p.matchType==='related'?'Related skills · Optional':'Skills requested by the JD'):p.sectionTitle||(p.kind==='skill'?'Skills':p.sectionKey),subtitle:p.itemTitle||p.category,items:[]};
     group.items.push(p);map.set(key,group);
   }
   return [...map.values()];
 },[items]);
 const visible=p=>filter==='all'||(filter==='skills'?p.kind==='skillAdd':(filter==='kept'?p.action==='keep':filter==='skipped'?skipped.has(p.id):filter==='applied'?applied.has(p.id):p.action!=='keep'&&!applied.has(p.id)&&!skipped.has(p.id)));
 const start=async()=>{setLocalError('');setFilter('pending');setRevision(v=>v+1);await generate(jd);};
 const onApply=(p,value,optionIndex,confirmed)=>{
   const r=apply({...p,value,optionIndex,confirmed});
   setLocalError(r.ok?'':r.message);
 };
 return <div className="h-full flex flex-col bg-[#fbfdff] font-sans">
   <header className="shrink-0 border-b border-zinc-200 bg-white p-3">
     <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold flex items-center gap-2 text-zinc-900"><Sparkles size={17} className="text-cyan-700"/> AI Resume Tailor</h2>
     {result&&<button type="button" onClick={()=>{reset();setLocalError('');setFilter('pending');}} disabled={loading} className="flex items-center gap-1 text-xs font-semibold text-zinc-600"><RotateCcw size={13}/> New review</button>}</div>
     <p className="mt-1 text-xs text-zinc-500">Job-specific rewrites and missing skills. You decide what changes.</p>
   </header>
   {(localError||error)&&<div role="alert" className="shrink-0 flex gap-2 bg-red-50 border-b border-red-100 p-3 text-xs text-red-800"><AlertCircle size={15}/><span>{localError||error}</span></div>}
   <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 space-y-3 pb-16">
     {error&&!loading&&<FeedbackPanel source="ai_error" initialCategory="ai_quality" label="Report an AI problem" question="What went wrong with the review?"/>}
     {!result&&<>
       {!hasDetails&&!evidence.trim()&&<div className="lg:hidden rounded-xl bg-cyan-50 p-3 text-sm space-y-2"><p>Import a resume first, or enter your details in Edit. Import sends the PDF for processing and can use AI.</p>
       <label className="block font-semibold">{importing?'Reading PDF…':'Import resume PDF'}<input type="file" accept=".pdf,application/pdf" className="block w-full mt-2 text-sm file:p-2 file:rounded-lg" disabled={importing||loading} onChange={e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>5242880||(!/\.pdf$/i.test(f.name)&&f.type!=='application/pdf'))return setLocalError('Choose a PDF up to 5 MB.');setLocalError('');importPdf(f)}}/></label></div>}
       {hasDetails&&!evidence.trim()&&<p className="text-sm">Add skills, projects or experience in Edit before tailoring.</p>}
       <div className="flex items-center justify-between gap-2"><label htmlFor="target-jd" className="flex items-center gap-2 text-xs font-semibold"><Target size={14}/> Target job description</label>
       <button className="lg:hidden min-h-11 px-3 rounded-lg bg-cyan-50 text-cyan-800 text-sm font-semibold" type="button" disabled={loading} onClick={()=>jd?(setJD(''),setPasteHint('')):pasteJD()}>{jd?'Clear':'Paste'}</button></div>
       {pasteHint&&<p role="status" className="text-xs">{pasteHint}</p>}
       <textarea id="target-jd" value={jd} onChange={e=>{setPasteHint("");setJD(e.target.value)}} disabled={loading} maxLength={30000} rows={7} placeholder="Paste the full job description…" className="w-full rounded-xl border border-zinc-200 bg-white p-3 text-base sm:text-sm leading-relaxed"/>
       <p className="text-right text-[11px] text-zinc-500">{jd.length.toLocaleString()} / 30,000</p>
       {jd.trim().length>=20&&counts.total>0&&<details className={box}><summary className="cursor-pointer text-xs font-semibold text-slate-700">Job match · {counts.found}/{counts.total} found</summary><div className="mt-2"><QuickMatchResult match={match}/></div></details>}
       <button type="button" onClick={openQuick} disabled={!evidence.trim()||loading||importing||jd.trim().length<20} className="w-full rounded-xl bg-cyan-700 text-white font-semibold py-3 text-sm disabled:opacity-50">Quick Resume</button>
       <p className="text-xs text-zinc-600">Get a draft based on your experience. Add missing job skills only if they apply to you.</p>
       <h3 className="border-t pt-3 font-semibold text-sm">Advanced tailoring</h3>
       <button type="button" onClick={start} disabled={loading||importing||jd.trim().length<20} className="w-full rounded-xl border border-cyan-700 text-cyan-800 font-semibold py-3 text-sm flex justify-center gap-2 items-center disabled:opacity-50">{loading?<Loader2 size={16} className="animate-spin"/>:<Sparkles size={16}/>} {loading?'Analyzing role and tailoring…':'Tailor for this job'}</button>
       <div role="status" className={box+' text-xs text-zinc-600 leading-relaxed'}>{loading?'The AI is interpreting the employer and role, comparing hiring priorities with your resume, and checking proposed improvements. You can still view your resume. No changes will be made until you choose them.':'Get stronger job-specific points, missing skill suggestions, and optional ideas for measurable achievements. Keep good points automatically, replace weaker ones, or choose to remove redundant content. Your resume stays editable throughout.'}</div>
     </>}
     {result&&<>
       {result.jobContext&&<section className={box} aria-label="Target job analysis"><h3 className="text-sm font-bold text-zinc-900">Target job analysis</h3><p className="text-sm font-semibold break-words text-slate-800">{[result.jobContext.company,result.jobContext.role].filter(Boolean).join(' · ')||'Target role'}</p>{(result.jobContext.domain||result.jobContext.seniority)&&<p className="text-xs text-slate-600 break-words">{[result.jobContext.domain,result.jobContext.seniority].filter(Boolean).join(' · ')}</p>}<p className="text-[11px] text-slate-500">AI interpretation of the supplied posting, not independent company research or a hiring prediction.</p><p className="text-xs text-slate-700 break-words"><strong>Top priorities:</strong> {result.jobContext.priorities.slice(0,2).map(p=>p.name).join(" · ")}</p><details><summary className="cursor-pointer text-xs font-semibold text-sky-800">What this employer is looking for</summary><div className="mt-2 space-y-2">{result.jobContext.priorities.map((p,i)=><div key={i} className="rounded-lg bg-slate-50 p-2 space-y-1"><p className="text-xs font-semibold break-words">{i+1}. {p.name}</p><p className="text-[10px] text-slate-500 capitalize">{p.kind}</p><p className="text-[11px] text-slate-600 break-words">JD: {p.jdQuote}</p>{p.evidenceIds.length>0&&<details><summary className="cursor-pointer text-[11px] text-emerald-800">Potentially relevant resume evidence ({p.evidenceIds.length})</summary>{p.evidenceIds.map(id=>{const source=items.find(v=>v.id===id)?.original;return source?<p key={id} className="text-[11px] mt-1 break-words text-slate-700">{source}</p>:null;})}</details>}{p.gap&&<p className="text-[11px] text-amber-900 break-words">Check: {p.gap}</p>}</div>)}</div></details></section>}
       {result.jobContextStatus==='unavailable'&&<p className={box+' text-xs text-slate-600'}>A structured role analysis was unavailable. Recommendations still use the full job description.</p>}
       <div className={box}>
        <div className="flex justify-between items-center"><h3 className="text-sm font-bold">Review complete</h3><button type="button" disabled={!applied.size||importing||loading} onClick={()=>{const r=undo();setLocalError(r.ok?'':r.message);}} className="flex gap-1 items-center text-xs text-zinc-600 disabled:opacity-40"><Undo2 size={14}/> Undo last</button></div>
        <div className="grid grid-cols-3 gap-1 text-center">{[[result.reviewedPointCount,'Reviewed'],[pending,'Pending'],[applied.size,'Applied']].map(([v,l])=><div key={l} className="bg-zinc-50 rounded-md py-2"><div className="text-lg font-bold">{v}</div><div className="text-[10px] text-zinc-500">{l}</div></div>)}</div>
        <p className="text-[11px] text-zinc-600">{kept} original points retained. Keeping a point does not mean the resume fully matches the job. Review suggested skills and wording; confirm new facts before applying.</p>
        {skillSuggestions.length>0&&<div className="rounded-lg border border-sky-100 bg-sky-50 p-3 space-y-2"><p className="text-sm font-semibold text-sky-900">{skillSuggestions.length} job-specific skill suggestions</p><p className="text-xs text-sky-800">{explicitSkills} requested by the JD · {skillSuggestions.length-explicitSkills} related to the role. Add only skills you actually have. For framework alternatives, choose the ones you know.</p><button type="button" onClick={()=>setFilter('skills')} className="min-h-10 text-xs font-semibold text-sky-800 underline">Review skills ({pendingSkills} pending)</button></div>}
        <details><summary className="text-xs text-zinc-600 cursor-pointer">View target JD</summary><p className="text-xs text-zinc-600 mt-2 whitespace-pre-wrap max-h-48 overflow-y-auto">{jd}</p></details>
       </div>
       {(applied.size>0||pending===0)&&<FeedbackPanel source="ai_review" prompt question="Were the AI suggestions useful?"/>}
       <nav aria-label="Recommendation filters" className="sticky top-0 z-10 rounded-lg border bg-white p-1 flex flex-wrap gap-1">
        {[['pending','Pending '+pending],...(skillSuggestions.length?[['skills','JD skills '+skillSuggestions.length]]:[]),['all','All'],['kept','Kept '+kept],['skipped','Skipped '+skipped.size],['applied','Applied '+applied.size]].map(([id,t])=><button key={id} type="button" aria-pressed={filter===id} onClick={()=>setFilter(id)} className={'flex-1 rounded-md px-2 py-2 text-[11px] font-semibold whitespace-nowrap '+(filter===id?'bg-zinc-900 text-white':'text-zinc-600 hover:bg-zinc-50')}>{t}</button>)}
       </nav>
       {!items.some(visible)&&<p className={box+' text-xs text-zinc-600'}>{filter==='pending'?'No pending recommendations. This does not guarantee a full job match. Check the job requirements before applying.':'No points in this view.'}</p>}
       {(filter==='pending'?[...groups].sort((a,b)=>Number(b.items.some(p=>p.kind==='skillAdd'&&p.matchType!=='related'&&visible(p)))-Number(a.items.some(p=>p.kind==='skillAdd'&&p.matchType!=='related'&&visible(p)))||Number(b.items.some(p=>p.kind==='skillAdd'&&visible(p)))-Number(a.items.some(p=>p.kind==='skillAdd'&&visible(p)))||Math.max(0,...b.items.filter(visible).map(rank))-Math.max(0,...a.items.filter(visible).map(rank))):groups).map(g=>{
        const list=g.items.filter(visible);if(!list.length)return null;
        if(filter==='pending')list.sort((a,b)=>rank(b)-rank(a));
        return <section key={g.key} className="space-y-2"><div className="border-b border-zinc-200 pb-1"><h3 className="text-xs font-bold text-zinc-800">{g.title}</h3>{g.subtitle&&<p className="text-[11px] text-zinc-500 break-words">{g.subtitle}</p>}</div>
          {list.map(p=><PointCard key={revision+':'+p.id} point={p} applied={applied.has(p.id)} skipped={skipped.has(p.id)} onApply={onApply} onSkip={skip} disabled={loading||importing}/>)}
        </section>;
       })}
     </>}
   </div>
 </div>;
};
