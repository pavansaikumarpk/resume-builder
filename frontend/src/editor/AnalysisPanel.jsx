import React,{useState,useEffect,useRef} from 'react';
import {Sparkles,Loader2,Target,AlertCircle,CheckCircle2,ArrowRight} from 'lucide-react';
import {useNavigate} from 'react-router-dom';
import {useResumeStore} from '../store/useResumeStore';

export const AnalysisPanel=()=>{
  const jd=useResumeStore(s=>s.targetJD);
  const setJD=useResumeStore(s=>s.setTargetJD);
  const loading=useResumeStore(s=>s.isTailoring);
  const importing=useResumeStore(s=>s.isImporting);
  const error=useResumeStore(s=>s.reviewError);
  const copy=useResumeStore(s=>s.tailoredCopy);
  const generate=useResumeStore(s=>s.generateTailoredResume);
  const navigate=useNavigate();
  const [opened,setOpened]=useState(false);
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  const open=result=>{
    setOpened(true);
    navigate('/workspace/'+result.id,{state:{tailoredFrom:result.sourceId,tailoredChanges:result.appliedCount,tailoredReviewed:result.reviewedCount}});
  };
  const start=async()=>{
    const result=await generate(jd);
    if(result&&mounted.current)open(result);
  };
  return <div className="h-full flex flex-col bg-[#fbfdff] font-sans">
    <header className="shrink-0 border-b border-zinc-200 bg-white p-4">
      <div className="flex items-center gap-2"><Sparkles size={18} className="text-cyan-700"/><h2 className="text-sm font-bold text-zinc-900">Tailor resume with AI</h2></div>
      <p className="mt-1 text-xs leading-relaxed text-zinc-500">One job description. One finished resume.</p>
    </header>
    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-4">
      <label htmlFor="target-jd" className="flex items-center gap-2 text-xs font-semibold text-zinc-800"><Target size={14}/> Target job description</label>
      <textarea id="target-jd" value={jd} onChange={e=>setJD(e.target.value)} maxLength={30000} rows={13} disabled={loading} placeholder="Paste the full job description here…" className="w-full rounded-xl border border-zinc-200 bg-white p-3 text-sm leading-relaxed text-zinc-900 focus:outline-none focus:ring-2 focus:ring-cyan-200"/>
      <p className="text-right text-[11px] text-zinc-500">{jd.length.toLocaleString()} / 30,000</p>
      <button type="button" onClick={start} disabled={loading||importing||jd.trim().length<20} className="w-full rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white font-semibold text-sm py-3.5 flex items-center justify-center gap-2 disabled:opacity-50">
        {loading?<Loader2 size={17} className="animate-spin"/>:<Sparkles size={17}/>} {loading?'Creating tailored resume…':'Generate tailored resume'}
      </button>
      {loading&&<div role="status" aria-live="polite" className="rounded-xl border border-cyan-100 bg-cyan-50 p-3 text-xs leading-relaxed text-cyan-900">Analyzing the job, rewriting relevant content, checking the full resume, and saving your editable copy. Your original stays unchanged.</div>}
      {error&&<div role="alert" className="flex gap-2 rounded-xl border border-red-100 bg-red-50 p-3 text-xs text-red-800"><AlertCircle size={16} className="shrink-0"/><span>{error}</span></div>}
      {copy&&!opened&&<button type="button" onClick={()=>open(copy)} className="w-full flex items-center justify-between rounded-xl border border-emerald-200 bg-white p-3 text-xs font-semibold text-emerald-800"><CheckCircle2 size={15}/> Open tailored resume <ArrowRight size={15}/></button>}
      {!loading&&<div className="rounded-xl border border-zinc-200 bg-white p-3 space-y-2 text-xs leading-relaxed text-zinc-600">
        <p className="font-semibold text-zinc-900">What you get</p>
        <p>Automatically tailored summary, experience, projects and skills. Relevant achievements are strengthened, redundant content is reduced, and your existing facts are preserved.</p>
        <p>A new private resume with the same template. Edit anything afterward or download the PDF immediately. No point-by-point approvals.</p>
      </div>}
    </div>
  </div>;
};
