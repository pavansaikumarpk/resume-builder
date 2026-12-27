import React from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import FeedbackPanel from '../components/FeedbackPanel';
import {FEEDBACK_SOURCES} from '../utils/feedback.js';
export default function FeedbackPage(){
 const [params]=useSearchParams(),requested=params.get('source'),source=FEEDBACK_SOURCES.includes(requested)?requested:'general';
 return <main className="min-h-[100dvh] bg-slate-50 px-4 py-8 text-slate-900"><div className="max-w-lg mx-auto space-y-4"><Link to="/" className="text-sm font-semibold text-blue-700">← HaveResume</Link><h1 className="text-2xl font-bold">Help us make HaveResume better</h1><p className="text-sm text-slate-600">For a personal reply, <a className="text-blue-700 underline" href="/#support">contact Sai</a>. Tell us what worked, what didn't, or what you need. No login required.</p><FeedbackPanel source={source} initiallyOpen question="How was your experience?"/><div className="flex flex-wrap gap-4 text-sm"><Link to="/check" className="text-blue-700">Free resume check</Link><Link to="/login" className="text-blue-700">Sign in</Link><Link to="/" className="text-blue-700">Return home</Link></div></div></main>;
}
