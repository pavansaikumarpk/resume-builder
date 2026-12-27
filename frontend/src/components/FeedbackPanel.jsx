import React,{useEffect,useId,useRef,useState} from 'react';
import {MessageSquare,Check,ChevronDown,Loader2} from 'lucide-react';
import {FEEDBACK_CATEGORIES,feedbackSnoozed,snoozeFeedback,browserStorage,canSubmitFeedback,submissionPayload,sendFeedback,feedbackContext} from '../utils/feedback.js';
import {reportEvent} from '../utils/telemetry.js';

// In-flow only. No overlay, no timer, no auto-opening, and no required feedback.
export default function FeedbackPanel({source='general',prompt=false,initiallyOpen=false,initialCategory=null,label='Give feedback',question='Was this helpful?'}){
 const id=useId(),[open,setOpen]=useState(initiallyOpen),[hidden,setHidden]=useState(()=>prompt&&feedbackSnoozed(browserStorage()));
 const [form,setForm]=useState({rating:null,category:initialCategory,note:''}),[details,setDetails]=useState(false),[sending,setSending]=useState(false),[done,setDone]=useState(false),[error,setError]=useState('');
 const pending=useRef(false),retry=useRef(null),live=useRef(true);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 useEffect(()=>{
  if(!prompt)return;
  const update=()=>{if(feedbackSnoozed(browserStorage()))setHidden(true);};
  window.addEventListener('hr-feedback-snooze',update);window.addEventListener('storage',update);
  return()=>{window.removeEventListener('hr-feedback-snooze',update);window.removeEventListener('storage',update);};
 },[prompt]);
 function snooze(){snoozeFeedback(browserStorage());window.dispatchEvent(new Event('hr-feedback-snooze'));}
 function dismiss(){setOpen(false);if(prompt){snooze();setHidden(true);reportEvent('feedback_prompt_dismissed');}}
 function update(key,value){setForm(old=>({...old,[key]:value,...(key==='note'?{quoteConsent:false}:{})}));setError('');}
 async function submit(e){
  e.preventDefault();if(pending.current||!canSubmitFeedback(form))return;
  pending.current=true;setSending(true);setError('');
  try{
   const key=JSON.stringify([source,form]);
   if(!retry.current||retry.current.key!==key)retry.current={key,id:crypto.randomUUID()};
   const payload=submissionPayload(source,form,retry.current.id,feedbackContext());
   await sendFeedback(payload);
   snooze();reportEvent('feedback_submitted');
   if(live.current){setDone(true);setForm({rating:null,category:null,note:''});}
  }catch(err){if(live.current)setError(err.message||'Could not send feedback. Please retry.');}
  finally{pending.current=false;if(live.current)setSending(false);}
 }
 if(done)return <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 p-3 text-xs font-medium text-emerald-800"><p role="status" className="flex items-center gap-2"><Check size={15}/> Thanks for helping us improve HaveResume.</p>{!prompt&&<button type="button" className="underline min-h-9" onClick={()=>{retry.current=null;setDone(false);setOpen(true);setDetails(false);}}>Send more feedback</button>}</div>
 if(prompt&&hidden&&!open)return null;
 if(!open)return <div className={'flex flex-wrap items-center gap-2 '+(prompt?'rounded-lg border border-slate-200 bg-white p-2':'')}>
  {prompt&&<span className="text-xs font-medium text-slate-700">{question}</span>}
  <button type="button" aria-expanded={false} aria-controls={id} onClick={()=>setOpen(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"><MessageSquare size={14}/>{prompt?'Rate this':label}</button>
  {prompt&&<button type="button" onClick={dismiss} className="ml-auto min-h-10 px-2 text-xs text-slate-500 hover:underline">Not now</button>}
 </div>;
 return <section id={id} aria-label="Product feedback" className="w-full min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-slate-900 space-y-3">
  <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold">{question}</h3><p className="text-xs text-slate-500 mt-1">Optional · Help us improve in a few seconds.</p></div>{!initiallyOpen&&<button type="button" disabled={sending} onClick={dismiss} className="min-h-9 shrink-0 px-2 text-xs text-slate-500">Close</button>}</div>
  <form onSubmit={submit} aria-busy={sending} className="space-y-3">
   <fieldset disabled={sending} className="min-w-0 space-y-3 disabled:opacity-60">
    <legend className="sr-only">Rate your experience</legend>
    <div role="group" aria-label="Rate your experience" className="grid grid-cols-5 gap-1">
     {[1,2,3,4,5].map(n=><button key={n} type="button" aria-label={n+' out of 5'} aria-pressed={form.rating===n} onClick={()=>update('rating',form.rating===n?null:n)} className={'min-h-11 rounded-lg border text-sm font-semibold '+(form.rating===n?'border-blue-600 bg-blue-50 text-blue-800':'border-slate-200 text-slate-600 hover:bg-slate-50')}>{n}</button>)}
    </div>
    <div className="flex justify-between text-[10px] text-slate-500"><span>Not helpful</span><span>Very helpful</span></div>
    <label className="block text-xs font-medium text-slate-700">What could be better? (optional)<select value={form.category||''} onChange={e=>update('category',e.target.value||null)} className="mt-1 block w-full min-h-11 rounded-lg border border-slate-200 bg-white p-2 text-base sm:text-sm"><option value="">Choose a topic</option>{FEEDBACK_CATEGORIES.map(([value,text])=><option key={value} value={value}>{text}</option>)}</select></label>
    <button type="button" onClick={()=>{setDetails(x=>!x);update("quoteConsent",false)}} aria-expanded={details} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 min-h-9"><ChevronDown size={14}/>{details?'Hide comment':'Add a comment (optional)'}</button>
    {details&&<div><label className="block text-xs font-medium">Your feedback<textarea rows={3} maxLength={500} value={form.note} onChange={e=>update('note',e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-base sm:text-sm" placeholder="What worked or what should change?"/></label><p className="text-[10px] text-slate-500 mt-1">Please don't include your resume, email, password or other private details. {form.note.length}/500</p></div>}
   {details&&form.note.trim()&&<label className="flex gap-2 text-xs items-start"><input type="checkbox" checked={!!form.quoteConsent} onChange={e=>update('quoteConsent',e.target.checked)}/>HaveResume may publish my comment anonymously as a testimonial. (Optional)</label>}
   </fieldset>
   {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
   <button type="submit" disabled={sending||!canSubmitFeedback(form)} className="w-full min-h-11 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-45 flex justify-center items-center gap-2">{sending&&<Loader2 size={15} className="animate-spin"/>}{sending?'Sending…':'Send feedback'}</button>
   <p className="text-[10px] text-slate-500">No account or resume details are attached. <a href="/privacy.html" target="_blank" rel="noopener noreferrer" className="underline">Privacy</a></p>
  </form>
 </section>;
}
