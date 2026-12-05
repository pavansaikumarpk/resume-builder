import React,{useEffect,useRef,useState} from 'react';
import {Loader2} from 'lucide-react';
import api from '../utils/api';
import {useResumeStore} from '../store/useResumeStore';
import {reviewEvidenceTargets} from '../utils/reviewSession.js';

const cls='w-full rounded-lg border border-zinc-200 bg-white p-2.5 text-xs text-zinc-900';
export function EvidenceCoach({requirement,jd,onClose}){
  const session=useResumeStore(s=>s.reviewSession);
  const apply=useResumeStore(s=>s.applyReviewChange);
  const targets=reviewEvidenceTargets(session?.base);
  const [selected,setSelected]=useState('');
  const [fact,setFact]=useState('');
  const [options,setOptions]=useState([]);
  const [choice,setChoice]=useState('');
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [completed,setCompleted]=useState(false);
  const req=useRef(null);
  useEffect(()=>()=>req.current?.abort(),[]);
  const target=targets.find(t=>t.id===selected);
  const reset=()=>{setOptions([]);setChoice('');setError('');};
  const draft=async()=>{
    if(!target||fact.trim().length<15||loading)return;
    const controller=new AbortController();req.current=controller;setLoading(true);reset();
    try{
      const {data}=await api.post('/ai/optimize-bullet',{bulletText:fact.trim(),jobDescription:jd},{signal:controller.signal,timeout:75000});
      if(controller.signal.aborted)return;
      if(!data?.success||!Array.isArray(data.options))throw Error('Invalid draft');
      const variants=[...new Set(data.options.filter(v=>typeof v==='string'&&v.trim()))].slice(0,3);
      setOptions([fact.trim(),...variants.filter(v=>v!==fact.trim())]);setChoice(variants[0]||fact.trim());
    }catch(e){if(!controller.signal.aborted)setError('Draft unavailable. Your resume is unchanged.');}
    finally{if(!controller.signal.aborted)setLoading(false);}
  };
  const add=()=>{
    if(!target||!choice.trim()||loading||completed)return;
    const result=apply({id:'evidence-'+requirement.id+'-'+target.id,kind:'bulletAdd',sectionKey:target.sectionKey,itemIndex:target.itemIndex,action:'add',value:choice.trim()});
    if(!result.ok){setError(result.message);return;}
    setCompleted(true);setError('');
  };
  return <div className="mt-3 rounded-lg border border-sky-200 bg-white p-3 space-y-2.5">
    <div className="flex justify-between gap-2"><h4 className="text-xs font-bold">Add real evidence</h4><button type="button" onClick={onClose} className="text-xs text-zinc-500">Close</button></div>
    <p className="text-xs text-zinc-600">Have you actually done work related to {requirement.quote}? Describe your own task, methods and result if known. If you lack this experience, leave the gap alone.</p>
    {!targets.length?<p className="text-xs text-zinc-600">Create a named experience or project entry, then review again.</p>:<>
    <label className="block text-[11px] font-semibold" htmlFor="evidence-entry">Correct resume entry</label>
    <select id="evidence-entry" className={cls} value={selected} disabled={loading||completed} onChange={e=>{setSelected(e.target.value);reset();}}><option value="">Select an entry</option>{targets.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select>
    <label className="block text-[11px] font-semibold" htmlFor="evidence-fact">What did you do?</label>
    <textarea id="evidence-fact" value={fact} disabled={loading||completed} maxLength={2000} rows={4} onChange={e=>{setFact(e.target.value);reset();}} className={cls} placeholder="Only facts you can explain in an interview. Numbers are optional."/>
    <button type="button" disabled={!target||fact.trim().length<15||loading||completed} onClick={draft} className="flex items-center justify-center gap-2 w-full rounded-lg bg-sky-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{loading&&<Loader2 size={14} className="animate-spin"/>}{loading?'Checking draft…':'Draft a targeted point'}</button>
    {options.length>0&&!completed&&<div className="space-y-2"><p className="text-[11px] font-semibold">Select accurate wording</p>{options.map((v,i)=><label key={i} className="flex items-start gap-2 text-xs"><input type="radio" checked={choice===v} onChange={()=>setChoice(v)}/><span>{i===0?'Your wording: ':''}{v}</span></label>)}<p className="text-[11px] text-zinc-500">Confirm the selected point is accurate and belongs to this entry.</p><button type="button" onClick={add} disabled={!choice.trim()} className="w-full rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">Confirm and add point</button></div>}
    {completed&&<p role="status" className="text-xs text-emerald-800">Point added. Run a fresh review to update job fit. You can undo the addition.</p>}
    {error&&<p role="alert" className="text-xs text-amber-800">{error}</p>}
    </>}
  </div>;
}
