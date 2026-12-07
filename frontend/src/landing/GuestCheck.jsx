import React,{useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,ArrowRight,ShieldCheck} from 'lucide-react';
import {quickMatch} from '../utils/quickMatch.js';
import {reportEvent} from '../utils/telemetry.js';
import {QuickMatchResult} from '../components/QuickMatchResult';
import FeedbackPanel from '../components/FeedbackPanel';

export default function GuestCheck(){
 const [resume,setResume]=useState(''),[jd,setJD]=useState(''),[result,setResult]=useState(null);
 return <div className="min-h-screen bg-slate-50 text-slate-900">
  <header className="border-b bg-white"><nav className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between"><Link to="/" className="flex items-center gap-2 font-semibold"><img src="/haveresume-mark.svg" width="32" height="32" alt=""/>haveResume</Link><Link to="/" className="flex items-center gap-1 text-sm text-slate-600"><ArrowLeft size={15}/> Home</Link></nav></header>
  <main className="max-w-4xl mx-auto px-4 py-8 space-y-5">
   <div><h1 className="text-3xl font-bold tracking-tight">Check your resume for a job</h1><p className="mt-2 text-sm leading-6 text-slate-600">Paste your own resume and job description to see which commonly used technical terms appear in both. No account required.</p><p className="mt-3 flex items-start gap-2 text-xs text-emerald-800"><ShieldCheck size={16} className="shrink-0"/> This check runs in your browser. The text is not sent to a server or saved by this page.</p></div>
   <form onSubmit={e=>{e.preventDefault();setResult(quickMatch(resume,jd));reportEvent('guest_check_complete');}} className="space-y-4">
    <div className="grid md:grid-cols-2 gap-3">
     <label className="block text-sm font-semibold">Your resume<textarea required minLength={20} maxLength={100000} value={resume} onChange={e=>{setResume(e.target.value);setResult(null);}} rows={11} placeholder="Paste resume text…" className="mt-2 block w-full rounded-xl border border-slate-200 bg-white p-3 text-base font-normal leading-6"/></label>
     <label className="block text-sm font-semibold">Job description<textarea required minLength={20} maxLength={30000} value={jd} onChange={e=>{setJD(e.target.value);setResult(null);}} rows={11} placeholder="Paste the job description…" className="mt-2 block w-full rounded-xl border border-slate-200 bg-white p-3 text-base font-normal leading-6"/></label>
    </div>
    <div className="flex flex-wrap gap-3"><button className="min-h-12 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50" disabled={resume.trim().length<20||jd.trim().length<20}>Check matching terms</button><button type="button" onClick={()=>{setResume('');setJD('');setResult(null);}} className="rounded-lg border bg-white px-4 py-3 text-sm">Clear text</button></div>
   </form>
   {result&&<section aria-live="polite" className="space-y-4 rounded-xl border bg-white p-4 sm:p-6"><QuickMatchResult match={result}/><FeedbackPanel source="guest_check" prompt question="Was this resume check useful?"/><div className="border-t pt-4"><h2 className="font-semibold">Want tailored, evidence-based wording?</h2><p className="mt-1 text-sm text-slate-600">Create an account to import your resume, review AI-generated improvements, edit the result and export a PDF. Your pasted text is not automatically transferred.</p><Link to="/signup" className="mt-3 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white">Tailor my resume <ArrowRight size={16}/></Link></div></section>}
   <p className="text-xs text-slate-500"><a className="underline" href="/privacy.html">Privacy and data use</a></p>
  </main>
 </div>;
}
