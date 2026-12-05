import React,{useReducer,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight,Check,ChevronDown,FileText,RotateCcw,Undo2} from 'lucide-react';
import {sample,recommendations,initialDemo,demoReducer,sampleResume} from './sampleDemo.js';

export function SampleDemo(){
  const [state,dispatch]=useReducer(demoReducer,undefined,initialDemo);
  const [active,setActive]=useState('project');
  const [selected,setSelected]=useState(0);
  const point=recommendations.find(p=>p.id===active);
  const choice=state.choices[active];
  const applied=Object.values(state.choices).filter(c=>c.status==='applied').length;
  const pending=recommendations.filter(p=>!state.choices[p.id]).length;
  const resume=sampleResume(state);
  const choose=id=>{setActive(id);setSelected(0);};
  const act=type=>{
    dispatch({type,id:active,option:selected});
    const next=recommendations.find(p=>p.id!==active&&!state.choices[p.id]);
    if(next)choose(next.id);
  };
  const reset=()=>{dispatch({type:'reset'});choose('project');};
  const undo=()=>{const last=state.history.at(-1);dispatch({type:'undo'});if(last)choose(last);};
  return <section id="sample-demo" aria-labelledby="sample-heading" className="scroll-mt-24 rounded-2xl border border-blue-100 bg-white shadow-[0_20px_60px_rgba(30,64,175,0.10)] overflow-hidden">
    <div className="border-b border-slate-100 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="sample-heading" className="text-base font-bold text-slate-950">Try resume tailoring</h2><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">No sign-up</span></div>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">Interactive sample with fictional data and prewritten suggestions. No live AI request.</p>
      <details className="mt-3 rounded-lg bg-slate-50 border border-slate-200 p-3">
        <summary className="cursor-pointer list-none flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">{sample.role}<ChevronDown size={14} className="shrink-0"/></summary>
        <p className="mt-2 text-xs leading-relaxed text-slate-600">{sample.job}</p>
      </details>
      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Sample job requirements">{sample.requirements.map(r=><span key={r} className="rounded-md bg-blue-50 px-2 py-1 text-[11px] text-blue-800">{r}</span>)}</div>
    </div>
    <div className="grid min-w-0 gap-0 sm:grid-cols-[1.05fr_0.95fr]">
      <div className="min-w-0 p-3 sm:p-4">
        <div role="status" className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500"><span>{pending} pending · {applied} applied</span><button type="button" onClick={undo} disabled={!state.history.length} className="inline-flex gap-1 items-center text-blue-700 disabled:text-slate-400"><Undo2 size={12}/> Undo</button></div>
        <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Choose a sample recommendation">
          {recommendations.map((p,i)=><button key={p.id} type="button" aria-pressed={active===p.id} onClick={()=>choose(p.id)} className={'rounded-md px-2 py-1.5 text-[11px] font-semibold border '+(active===p.id?'border-blue-500 bg-blue-50 text-blue-800':'border-slate-200 text-slate-600 hover:bg-slate-50')}>{['Project','Summary','Remove'][i]}{state.choices[p.id]?' ✓':''}</button>)}
        </div>
        <div className="mt-3 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-900">{point.section}</h3>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Original</p><p className="mt-1 text-xs leading-relaxed text-slate-700">{point.original}</p></div>
          {point.action==='replace'?<fieldset disabled={!!choice} className="space-y-2"><legend className="text-xs font-semibold text-slate-900 mb-2">Choose a better point</legend>
            {point.options.map((option,i)=><label key={point.id+i} className={'block rounded-lg border p-2.5 cursor-pointer '+((choice?.status==='applied'?choice.option:selected)===i?'border-blue-500 bg-blue-50/50':'border-slate-200')}>
              <span className="flex items-center gap-2 text-[11px] font-semibold text-blue-800"><input type="radio" name="sample-option" checked={(choice?.status==='applied'?choice.option:selected)===i} onChange={()=>setSelected(i)} className="accent-blue-600"/>{i===0?'Option 1 · Recommended':'Option 2 · Alternative'}</span>
              <span className="mt-1 block text-xs leading-relaxed text-slate-800">{option.text}</span><span className="mt-1.5 block text-[11px] leading-relaxed text-slate-600">{option.reason}</span>
            </label>)}
          </fieldset>:<p className="rounded-lg border border-slate-200 p-2.5 text-xs leading-relaxed text-slate-600">{point.reason}</p>}
          {choice?<p role="status" className="text-xs font-semibold text-slate-600">{choice.status==='applied'?'Change applied to the sample.':'Skipped. Original kept.'}</p>:<div className="flex gap-2"><button type="button" onClick={()=>act('apply')} className={'flex-1 rounded-lg px-2.5 py-2.5 text-xs font-semibold '+(point.action==='remove'?'border border-red-200 text-red-700 hover:bg-red-50':'bg-blue-600 text-white hover:bg-blue-700')}>{point.action==='remove'?'Remove point':'Replace with option '+(selected+1)}</button><button type="button" onClick={()=>act('skip')} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Skip</button></div>}
          <p className="flex items-start gap-1.5 text-[11px] text-slate-600"><Check size={13} className="shrink-0 text-emerald-700 mt-0.5"/> Strong JUnit testing point kept unchanged.</p>
        </div>
      </div>
      <div className="min-w-0 bg-slate-100/80 border-t sm:border-t-0 sm:border-l border-slate-200 p-3 sm:p-4">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600"><FileText size={13}/> Live sample preview</div>
        <div aria-live="polite" className="mt-3 rounded-sm border border-slate-200 bg-white p-3 text-[11px] leading-[1.5] text-slate-900 shadow-sm break-words">
          <p className="text-center text-sm font-bold tracking-tight">{sample.name}</p>
          <div className="mt-3"><h4 className="border-b border-slate-400 text-[10px] font-bold uppercase tracking-wide">Summary</h4><p className={'mt-1 '+(state.choices.summary?.status==='applied'?'bg-emerald-50':'')}>{resume.summary}</p></div>
          <div className="mt-2.5"><h4 className="border-b border-slate-400 text-[10px] font-bold uppercase tracking-wide">Education</h4><p className="mt-1">{sample.education}</p></div>
          <div className="mt-2.5"><h4 className="border-b border-slate-400 text-[10px] font-bold uppercase tracking-wide">Projects</h4><p className="mt-1 font-semibold">{sample.project}</p>
            <ul className="pl-3 list-disc mt-1 space-y-1">{resume.bullets.map((b,i)=><li key={i} className={i===0&&state.choices.project?.status==='applied'?'bg-emerald-50':''}>{b}</li>)}</ul>
          </div>
          <div className="mt-2.5"><h4 className="border-b border-slate-400 text-[10px] font-bold uppercase tracking-wide">Skills</h4><p className="mt-1">{sample.skills}</p></div>
        </div>
        <p className="mt-2 text-[10px] text-slate-500">Illustrative resume layout. Your actual PDF is generated in the editor.</p>
        <button type="button" onClick={reset} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700"><RotateCcw size={13}/> Reset sample</button>
      </div>
    </div>
    <div className="border-t border-slate-100 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-slate-600">{pending===0?'Sample review complete.':'Try it with your own experience.'}</p>
      <Link to="/signup" className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700">Tailor my resume <ArrowRight size={14}/></Link>
    </div>
  </section>;
}
