import React,{lazy,Suspense,useEffect,useRef,useState} from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Menu, X } from 'lucide-react';
const loadDemo=()=>import('./SampleDemo').then(m=>({default:m.SampleDemo}));
const SampleDemo=lazy(loadDemo);
function DeferredDemo(){
 const ref=useRef(null),[ready,setReady]=useState(false);
 useEffect(()=>{
  if(!('IntersectionObserver' in window)){setReady(true);return;}
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setReady(true);observer.disconnect();}},{rootMargin:'300px'});
  if(ref.current)observer.observe(ref.current);
  return()=>observer.disconnect();
 },[]);
 const teaser=<div className="rounded-2xl border border-blue-100 bg-white p-5 sm:p-8 space-y-3"><p className="text-xs font-semibold text-blue-600">SEE THE DIFFERENCE</p><h2 className="font-bold text-xl">Better wording, same facts.</h2><p className="text-xs text-slate-500">Original point</p><p className="rounded-lg bg-slate-50 p-3 text-sm">Worked on Python APIs for 20 users.</p><p className="text-xs text-emerald-700 font-semibold">Suggested improvement</p><p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Developed Python APIs supporting 20 users.</p><button type="button" onClick={()=>setReady(true)} className="text-sm font-semibold text-blue-700">Explore the interactive sample</button></div>;
 return <div ref={ref} id="sample-demo" className="scroll-mt-24 min-w-0">{ready?<Suspense fallback={teaser}><SampleDemo/></Suspense>:teaser}</div>;
}

export const LandingPage = () => {
  const [menuOpen, setMenuOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-[#f7faff] text-slate-900 font-sans selection:bg-blue-100 selection:text-blue-900">
      <header className="sticky top-0 z-40 border-b border-blue-100/80 bg-white/90 backdrop-blur-xl">
        <nav className="max-w-6xl mx-auto h-[70px] px-5 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 font-bold tracking-tight text-[20px] text-slate-950">
            <img
              src="/haveresume-mark.svg"
              alt="haveResume"
              className="w-10 h-10 object-contain"
            />
            <span>haveResume</span>
          </Link>

          <div className="hidden md:flex items-center gap-7 text-[13px] font-medium text-slate-600">
            <Link to="/check" className="hover:text-blue-600">Free resume check</Link><a href="#sample-demo" className="hover:text-blue-600">Try a sample</a>
            <Link to="/login" className="hover:text-blue-600 transition-colors">Sign in</Link>
            <Link to="/signup" className="px-4 py-2.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors shadow-sm">Sign up</Link>
          </div>

          <button onClick={() => setMenuOpen(!menuOpen)} className="md:hidden p-2 text-slate-600" aria-label="Toggle menu">
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </nav>
        {menuOpen && (
          <div className="md:hidden border-t border-blue-100 bg-white px-5 py-4 space-y-4">
            <Link to="/check" className="block text-sm text-slate-600">Free resume check</Link><a href="#sample-demo" onClick={() => setMenuOpen(false)} className="block text-sm text-slate-600">Try a sample</a>
            <Link to="/login" onClick={() => setMenuOpen(false)} className="block text-sm text-slate-600">Sign in</Link>
            <Link to="/signup" onClick={() => setMenuOpen(false)} className="block w-full text-center py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold">Sign up</Link>
          </div>
        )}
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="absolute -top-32 -left-32 w-[500px] h-[500px] rounded-full bg-blue-100/60 blur-3xl pointer-events-none" />
          <div className="absolute top-16 -right-40 w-[520px] h-[520px] rounded-full bg-sky-100/70 blur-3xl pointer-events-none" />
          <div className="max-w-6xl mx-auto px-4 sm:px-5 pt-10 pb-12 lg:pt-20 lg:pb-20 relative">
            <div className="grid lg:grid-cols-[0.85fr_1.15fr] gap-10 lg:gap-12 items-center">
              <div>
                <p className="text-[11px] font-bold tracking-[0.18em] text-blue-600 mb-5">BUILT FOR YOUR NEXT APPLICATION</p>
                <h1 className="text-[34px] sm:text-5xl lg:text-[56px] font-bold tracking-[-0.045em] leading-[1.04] text-slate-950">
                  Tailor your resume.<br /><span className="text-blue-600">Apply with confidence.</span>
                </h1>
                <p className="mt-6 max-w-xl text-[17px] leading-8 text-slate-600">Turn college projects and experience into stronger, job-specific resume points. Compare AI suggestions, keep what is accurate, and export an ATS-friendly PDF.</p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link to="/check" className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 shadow-sm">Check my resume <ArrowRight size={17} /></Link>
                  <Link to="/signup" className="inline-flex items-center justify-center px-5 py-3.5 rounded-lg border border-blue-200 bg-white text-blue-700 font-semibold hover:bg-blue-50">Build my resume</Link>
                </div>
                <p className="mt-2 text-xs text-slate-500">Free local keyword check, no account needed. <a href="#sample-demo" className="underline text-blue-700">Try the interactive sample.</a></p>
                <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-slate-500">
                  <span className="flex items-center gap-1.5"><Check size={14} className="text-blue-600" /> ATS-friendly</span>
                  <span className="flex items-center gap-1.5"><Check size={14} className="text-blue-600" /> Clean templates</span>
                  <span className="flex items-center gap-1.5"><Check size={14} className="text-blue-600" /> PDF export</span>
                </div>
              </div>

              <DeferredDemo />

            </div>
          </div>
        </section>
        <section aria-labelledby="how-it-works" className="border-t border-blue-100 bg-white">
          <div className="max-w-6xl mx-auto px-5 py-14 lg:py-20">
            <h2 id="how-it-works" className="text-3xl font-bold tracking-tight text-slate-950">How haveResume works</h2>
            <p className="mt-3 text-slate-600">A simpler way to prepare resumes for different job descriptions, without starting over each time.</p>
            <ol className="mt-8 grid gap-6 md:grid-cols-3">
              {[
                ['Add your experience', 'Build a resume with your education, skills, projects and work experience.'],
                ['Tailor to the role', 'Paste a job description and review AI suggestions. Keep only changes that accurately reflect your experience.'],
                ['Download your PDF', 'Choose a clean resume template, review the finished document and export it.'],
              ].map(([title, description], index) => (
                <li key={title} className="rounded-xl border border-blue-100 bg-slate-50 p-6">
                  <span className="text-sm font-semibold text-blue-600">Step {index + 1}</span>
                  <h3 className="mt-2 text-lg font-semibold text-slate-950">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
                </li>
              ))}
            </ol>
            <Link to="/signup" className="mt-8 inline-flex items-center gap-2 font-semibold text-blue-700 hover:text-blue-900">Start building your resume <ArrowRight size={17} /></Link>
          </div>
        </section>
        <section aria-labelledby="student-guide" className="border-t border-blue-100 bg-[#f7faff]">
          <div className="max-w-6xl mx-auto px-5 py-12">
            <h2 id="student-guide" className="text-2xl font-bold tracking-tight text-slate-950">Applying for your first job or internship?</h2>
            <p className="mt-3 max-w-2xl text-slate-600 leading-7">Learn how to structure a student resume, describe your projects and tailor your experience to the role without inventing qualifications.</p>
            <a href="/student-resume-guide.html" className="mt-5 inline-flex items-center gap-2 font-semibold text-blue-700 hover:text-blue-900">Read the student resume guide <ArrowRight size={17} /></a>
          </div>
        </section>
      </main>

      <footer className="border-t border-blue-100 bg-white"><div className="max-w-6xl mx-auto px-5 py-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-slate-400"><span>© {new Date().getFullYear()} haveResume.</span><div className="flex flex-wrap gap-4"><a href="/privacy.html" className="hover:text-blue-600">Privacy &amp; data use</a><a href="mailto:nahg9957@gmail.com" className="hover:text-blue-600">Contact</a><Link to="/login" className="hover:text-blue-600 transition-colors">Sign in</Link></div></div></footer>
    </div>
  );
};
