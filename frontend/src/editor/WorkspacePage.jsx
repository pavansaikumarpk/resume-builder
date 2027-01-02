import { useShallow } from 'zustand/react/shallow';
import QuickResume from './QuickResume';
import React, { useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useResumeStore } from '../store/useResumeStore';
import { EditorPanel } from './EditorPanel';
import { PreviewPanel } from './PreviewPanel';
import { AnalysisPanel } from './AnalysisPanel';
import { Loader2, ArrowLeft, Cloud, Sparkles, Pencil, FileText } from 'lucide-react';
import {useCompactViewport} from '../utils/useCompactViewport.js';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';

export default function WorkspacePage() {
  const { id } = useParams();
  const [quick,setQuick]=React.useState(null);
  const navigate = useNavigate();
  const location=useLocation();
  const [showTailoredBanner,setShowTailoredBanner]=React.useState(true);
  const { fetchActiveResume, isLoading, activeResume, isSaving, loadError, saveError, retrySave, flushPendingSave } = useResumeStore(useShallow(s => ({
    fetchActiveResume: s.fetchActiveResume,
    isLoading: s.isLoading,
    activeResume: s.activeResume,
    isSaving: s.isSaving,
    loadError: s.loadError,
    saveError: s.saveError,
    retrySave: s.retrySave,
    flushPendingSave: s.flushPendingSave,
  })));
  const [isAiMode, setIsAiMode] = React.useState(false);
  const aiPanelRef = useRef(null);
  const compact=useCompactViewport();
  const [mobileTab,setMobileTab]=React.useState('edit');
  const [previewOpened,setPreviewOpened]=React.useState(false);
  const selectMobileTab=tab=>{if(tab==='preview')setPreviewOpened(true);setMobileTab(tab);};

  useEffect(() => {
    if (id) {setQuick(null);fetchActiveResume(id);setShowTailoredBanner(true);setMobileTab(location.state?.quickStart?'tailor':'edit');setPreviewOpened(false);}
  }, [id, fetchActiveResume, location.state?.quickStart]);

  useEffect(()=>{
    if(!isSaving&&!saveError)return;
    const onBeforeUnload=event=>{event.preventDefault();event.returnValue='';};
    const onHidden=()=>{if(document.visibilityState==='hidden')flushPendingSave();};
    window.addEventListener('beforeunload',onBeforeUnload);
    document.addEventListener('visibilitychange',onHidden);
    return()=>{window.removeEventListener('beforeunload',onBeforeUnload);document.removeEventListener('visibilitychange',onHidden);};
  },[isSaving,saveError,flushPendingSave]);

  useEffect(() => {
    if (!compact && !isLoading && activeResume?._id === id && location.state?.quickStart) {
      aiPanelRef.current?.expand();
    }
  }, [compact, isLoading, activeResume?._id, id, location.state?.quickStart]);

  const toggleAiMode = () => {
    const nextState = !isAiMode;
    setIsAiMode(nextState);
    if (aiPanelRef.current) {
      if (nextState) aiPanelRef.current.expand();
      else aiPanelRef.current.collapse();
    }
  };

  if (isLoading||(!loadError&&activeResume?._id!==id)) {
    return (
      <div className="h-[100dvh] w-full flex items-center justify-center bg-white">
        <Loader2 className="animate-spin text-zinc-900" size={32} />
      </div>
    );
  }

  if (!activeResume) {
    return (
      <div className="h-[100dvh] w-full flex flex-col items-center justify-center gap-4 bg-white px-6 text-center">
        <p className="text-sm text-zinc-600">{loadError || 'This resume could not be loaded.'}</p>
        <button type="button" onClick={() => navigate('/dashboard')} className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-700">
          Back to dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full bg-white flex flex-col overflow-hidden font-sans text-zinc-900 selection:bg-zinc-900/5 selection:text-zinc-950">
      
      {/* HEADER */}
      <header className="h-14 bg-white border-b border-zinc-100 flex items-center justify-between px-2 sm:px-4 gap-2 z-20 shrink-0 shadow-inner relative">
        <div className="min-w-0 flex items-center gap-2 sm:gap-3">
          <button onClick={() => {if(saveError&&!window.confirm('Some changes may not be saved. Leave anyway?'))return;flushPendingSave();navigate('/dashboard');}} aria-label="Back to dashboard" className="shrink-0 p-2.5 bg-[#fbfdff] border border-zinc-100 hover:bg-white rounded-md text-zinc-600 hover:text-zinc-900 transition-colors">
            <ArrowLeft size={16} />
          </button>
          <div className="h-4 w-px bg-zinc-100 mx-1"></div>
          <h1 className="font-semibold text-zinc-900 text-sm tracking-tight truncate min-w-0 max-w-[300px]">
            {activeResume.title || 'Untitled Resume'}
          </h1>
          {isSaving && (
            <span className="shrink-0 text-[10px] font-medium text-zinc-500 flex items-center gap-1.5 bg-[#fafafa] border border-zinc-100 px-2 py-0.5 rounded-md ml-2 uppercase tracking-widest">
              <Cloud size={12} className="animate-pulse text-zinc-400" /> Saving...
            </span>
          )}
          {saveError && <button type="button" onClick={retrySave} className="shrink-0 ml-1 min-h-9 px-2 rounded border border-red-200 text-[11px] font-semibold text-red-700" title={saveError}>Retry save</button>}
        </div>

        {!compact&&<button onClick={toggleAiMode} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all duration-200 text-xs font-semibold ${isAiMode ? "bg-[#e0f2fe] border-sky-300 text-sky-700 shadow-inner" : "bg-white border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-[#fafafa]"}`}>
          <Sparkles size={14} className={isAiMode ? "text-sky-600" : "text-zinc-400"} />
          AI Co-Pilot
          <div className={`ml-1 w-6 h-3.5 rounded-full p-0.5 transition-colors ${isAiMode ? 'bg-[#06b6d4]' : 'bg-zinc-300'}`}>
            <div className={`w-2.5 h-2.5 bg-white rounded-full shadow-sm transition-transform duration-300 ${isAiMode ? 'translate-x-2.5' : 'translate-x-0'}`} />
          </div>
        </button>}
      </header>

      {quick&&<QuickResume {...quick} close={()=>setQuick(null)}/>}
      {showTailoredBanner&&location.state?.tailoredFrom&&activeResume?._id===id&&<div role="status" className="shrink-0 flex flex-wrap items-center gap-2 border-b border-emerald-100 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">
        <span className="font-semibold">Tailored resume ready.</span>
        <span>{location.state.tailoredChanges} changes applied · {location.state.tailoredReviewed} points reviewed. Edit or download your new copy.</span>
        <button type="button" className="ml-auto underline" onClick={()=>navigate('/workspace/'+location.state.tailoredFrom)}>Open original</button>
        <button type="button" className="px-2" aria-label="Dismiss" onClick={()=>setShowTailoredBanner(false)}>×</button>
      </div>}
      {/* THREE COLUMN FLEX RESIZABLE WORKSPACE */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {compact?<div className="mobile-workspace h-full min-h-0 flex flex-col">
          <nav aria-label="Workspace views" className="shrink-0 grid grid-cols-3 gap-1 border-b bg-white p-2">
            {[['edit','Edit',Pencil],['tailor','AI Tailor',Sparkles],['preview','Preview & PDF',FileText]].map(([key,title,Icon])=><button type="button" key={key} aria-pressed={mobileTab===key} onClick={()=>selectMobileTab(key)} className={'min-h-[48px] min-w-0 rounded-lg flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold '+(mobileTab===key?'bg-sky-100 text-sky-900':'text-zinc-600 hover:bg-zinc-50')}><Icon size={17}/>{title}</button>)}
          </nav>
          <div className="relative flex-1 min-h-0 overflow-hidden">
            <div className={mobileTab==='edit'?'absolute inset-0 overflow-auto':'hidden'}><EditorPanel/></div>
            <div className={mobileTab==='tailor'?'absolute inset-0':'hidden'}><AnalysisPanel setQuick={setQuick}/></div>
            {previewOpened&&<div className={mobileTab==='preview'?'absolute inset-0':'hidden'}><PreviewPanel mobile/></div>}
          </div>
        </div>:<PanelGroup direction="horizontal" autoSaveId="resumn-workspace-layout-v8">
          
          <Panel 
            ref={aiPanelRef}
            collapsible={true} 
            defaultSize={0}
            collapsedSize={0}
            minSize={20}
            maxSize={35}
            onCollapse={() => setIsAiMode(false)}
            onExpand={() => setIsAiMode(true)}
            className="transition-all duration-300 ease-in-out"
          >
            {/* 1. LEFT PANEL (ICE BLUE TINT) */}
            <div className="h-full bg-[#fbfdff] flex flex-col border-r border-zinc-100 relative z-10 shadow-[0_0_24px_rgba(0,0,0,0.02)]">
              {isAiMode && <AnalysisPanel setQuick={setQuick}/>}
            </div>
          </Panel>

          {isAiMode && (
            <PanelResizeHandle className="w-1.5 bg-transparent hover:bg-sky-50 active:bg-sky-100 transition-colors cursor-col-resize z-20" />
          )}

          <Panel minSize={35} defaultSize={45}>
            {/* 2. MIDDLE PANEL (NEUTRAL OFF-WHITE) */}
            <div className="h-full bg-[#fafafa] overflow-y-auto relative shadow-inner z-0">
              <EditorPanel />
            </div>
          </Panel>

          <PanelResizeHandle className="w-1.5 bg-transparent hover:bg-[#fafafa] transition-colors cursor-col-resize border-x border-zinc-100/50 z-20" />

          <Panel minSize={35} defaultSize={45} maxSize={65}>
             {/* 3. RIGHT PANEL (WARM EGGSHELL) */}
            <div className="h-full bg-[#fcf8f2] flex flex-col relative shrink-0 z-0">
              <PreviewPanel />
            </div>
          </Panel>

        </PanelGroup>}
      </div>
    </div>
  );
}