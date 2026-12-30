import {exportIssues} from '../utils/resumeQuality.js';
import { useShallow } from 'zustand/react/shallow';
import React, { useState, useEffect, useRef } from 'react';
import { useResumeStore } from '../store/useResumeStore';
import { Download, Share2, FileText } from 'lucide-react';
import { TemplateSelector } from './TemplateSelector';
import {reportEvent} from '../utils/telemetry.js';
import FeedbackPanel from '../components/FeedbackPanel';


import {PdfPreview,useDocumentBlob} from './PdfPreview';

export const PreviewPanel = ({mobile=false}) => {
  const { activeResume, toggleResumeVisibility, sharingId, shareError, documentStyle, updateDocumentStyle } = useResumeStore(useShallow(s => ({
    activeResume: s.activeResume,
    toggleResumeVisibility: s.toggleResumeVisibility,
    sharingId: s.sharingId,
    shareError: s.shareError,
    documentStyle: s.documentStyle,
    updateDocumentStyle: s.updateDocumentStyle,
  })));
  const getBlob=useDocumentBlob();
  const [showTemplates, setShowTemplates] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [settingsOpen,setSettingsOpen]=useState(!mobile);
  const [zoom,setZoom]=useState(false);
  const [exported,setExported]=useState(null);
  const [exportError,setExportError]=useState('');
  const mounted=useRef(false),exportPending=useRef(false);
  const currentVersion=useRef(null);
  currentVersion.current={data:activeResume?.resumeData,template:activeResume?.templateName,style:documentStyle};
  const exportMatches=version=>version&&version.data===currentVersion.current.data&&version.template===currentVersion.current.template&&version.style===currentVersion.current.style;
  useEffect(()=>{setExported(previous=>previous&&!exportMatches(previous.version)?null:previous);},[activeResume?.resumeData,activeResume?.templateName,documentStyle]);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>()=>{if(exported?.url)URL.revokeObjectURL(exported.url);},[exported?.url]);

  if (!activeResume) return null;
  const { resumeData } = activeResume;
  const issues = exportIssues(resumeData);
  const incomplete = issues.length > 0;

  const changeSharing = () => {
    setCopied(false);
    return toggleResumeVisibility(activeResume._id, activeResume.isPublic);
  };
  const handleCopyLink = async () => {
    const url = `${window.location.origin}/p/${activeResume.slug}`;
    try { await navigator.clipboard.writeText(url); }
    catch { window.prompt('Copy this public link',url); return; }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload=async()=>{
    if(incomplete || exportPending.current)return;
    exportPending.current=true;
    const started=performance.now(),version=currentVersion.current;
    setIsExporting(true);setExportError('');setExported(null);
    try{
      const blob=await getBlob(version);
      const url=URL.createObjectURL(blob),filename='Resume.pdf';
      if(!mounted.current||!exportMatches(version)){URL.revokeObjectURL(url);if(mounted.current)setExportError('Your resume changed during export. Prepare the latest version again.');return;}
      setExported({url,filename,version});
      reportEvent('pdf_generate','ok',performance.now()-started);
      // The explicit link below lets mobile browsers save/open a PDF after
      // the asynchronous generation, rather than relying on synthetic clicks.
      if(!mobile){
       const link=document.createElement('a');link.href=url;link.download=filename;
       document.body.appendChild(link);link.click();link.remove();
      }
    }catch{
      reportEvent('pdf_generate','client_error',performance.now()-started);
      if(mounted.current)setExportError('PDF could not be generated. Please retry, or open this resume in Chrome or Safari.');
    }finally{exportPending.current=false;if(mounted.current)setIsExporting(false);}
  };


  return (
    <div className="h-full flex flex-col relative bg-[#18181b] overflow-hidden">
      {shareError?.id === activeResume._id && <div role="alert" className="shrink-0 bg-red-950 text-red-100 text-xs px-4 py-2">
        {shareError.message} <button type="button" className="underline font-semibold" onClick={changeSharing} disabled={!!sharingId}>Retry sharing change</button>
      </div>}
      <div className="shrink-0 w-full flex justify-center z-20 px-2 pt-2">
        <div className="bg-[#18181b] rounded-xl border border-zinc-800 p-2 flex flex-col gap-2 w-full max-w-2xl">
            <div className="flex flex-wrap items-center justify-between w-full gap-2 px-1">
                <div className="flex items-center gap-2">
                    <span className="hidden md:inline text-zinc-400 text-xs font-semibold uppercase tracking-wider">PDF preview</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                    <button type="button" aria-label="Choose template" onClick={() => setShowTemplates(true)} className="flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 px-3 py-1.5 rounded-xl transition-colors">
                        <FileText size={14} /> <span>Templates</span>
                    </button>
                    <div className="relative">
                        <button onClick={() => setShowShareMenu(!showShareMenu)} className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-xl transition-all ${activeResume.isPublic ? 'text-indigo-400 bg-indigo-500/10' : 'text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800'}`}>
                            <Share2 size={14} className={activeResume.isPublic ? "text-indigo-400" : "text-zinc-400"}/>
                            <span>Share</span>
                        </button>
                        {showShareMenu && (
                            <div className="absolute left-1/2 -translate-x-1/2 sm:right-0 sm:left-auto sm:translate-x-0 mt-2 w-56 bg-[#18181b] border border-zinc-800 rounded-xl shadow-xl overflow-hidden z-50">
                                <div className="p-3 border-b border-zinc-800 flex items-center justify-between">
                                    <span className="text-xs font-semibold text-zinc-300">Public Link</span>
                                    <input type="checkbox" aria-label="Public Link" checked={!!activeResume.isPublic} disabled={!!sharingId} onChange={changeSharing} className="accent-indigo-500 w-4 h-4 cursor-pointer" />
                                </div>
                                <div className="p-3">
                                    {sharingId === activeResume._id ? <p role="status" className="text-xs text-zinc-200">Updating link…</p> :
                                    shareError?.id === activeResume._id ? <p className="text-xs text-red-200">Sharing change unconfirmed.</p> :
                                    activeResume.isPublic ? (
                                        <button onClick={handleCopyLink} className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-medium rounded-lg border border-zinc-800 transition-colors">
                                            {copied ? 'Link Copied!' : 'Copy Link'}
                                        </button>
                                    ) : (
                                        <p className="text-xs text-zinc-500 text-center font-medium">Enable sharing to generate link.</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                    <button onClick={handleDownload} disabled={isExporting || incomplete} className="flex-1 sm:flex-none justify-center min-h-10 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-2 rounded-xl shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-70">
                        <Download size={14}/> <span>{isExporting ? 'Preparing…' : mobile?'Prepare PDF':'Download PDF'}</span>
                    </button>
                </div>
            </div>
            {incomplete && <p role="status" className="text-xs text-amber-200 p-1">Add {issues.join(' and ')} before downloading.</p>}
            {exportError&&<p role="alert" className="text-xs text-red-200 p-1">{exportError}</p>}
            {exported&&exportMatches(exported.version)&&<div className="flex flex-wrap gap-2 items-center rounded-lg bg-zinc-900 p-2 text-xs text-zinc-200">
              <span>PDF ready.</span>
              <a className="rounded-md bg-indigo-600 px-3 py-2 font-semibold text-white" href={exported.url} download={exported.filename} >Save PDF</a>
              <a className="underline px-2 py-2" href={exported.url} target="_blank" rel="noopener noreferrer">Open exact PDF</a>
              <span className="text-zinc-400">Prepare again after editing.</span>
            </div>}
            <div className="flex flex-wrap gap-2 items-center text-xs text-zinc-300">
              <button type="button" onClick={()=>setSettingsOpen(x=>!x)} aria-expanded={settingsOpen} className="min-h-9 rounded-md border border-zinc-700 px-3">{settingsOpen?'Hide formatting':'Formatting'}</button>
              <button type="button" onClick={()=>setZoom(x=>!x)} aria-pressed={zoom} className="min-h-9 rounded-md border border-zinc-700 px-3">{zoom?'Fit page':'Zoom to actual size'}</button>
            </div>
            {settingsOpen&&<div className="flex flex-wrap items-center gap-2 sm:gap-4 px-1 py-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wide">Font</span>
                  <select value={documentStyle?.fontFamily || 'Times-Roman'} onChange={(e) => updateDocumentStyle({ fontFamily: e.target.value })} className="bg-zinc-900 border border-zinc-700 text-xs font-medium text-zinc-300 rounded-lg px-2 py-1 outline-none cursor-pointer hover:bg-zinc-800 transition-colors">
                      <option value="Times-Roman">Classic Serif</option>
                      <option value="Helvetica">Modern Sans</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wide">Size (pt)</span>
                  <input type="number" min="8" max="18" value={documentStyle?.fontSize || 10} onChange={(e) => updateDocumentStyle({ fontSize: Number(e.target.value) })} className="bg-zinc-900 border border-zinc-700 text-xs font-medium text-zinc-300 rounded-lg px-2 py-1 w-16 outline-none hover:bg-zinc-800 transition-colors" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wide">Spacing</span>
                  <select value={documentStyle?.lineSpacing || 'standard'} onChange={(e) => updateDocumentStyle({ lineSpacing: e.target.value })} className="bg-zinc-900 border border-zinc-700 text-xs font-medium text-zinc-300 rounded-lg px-2 py-1 outline-none cursor-pointer hover:bg-zinc-800 transition-colors">
                      <option value="tight">Tight</option>
                      <option value="standard">Normal</option>
                      <option value="loose">Loose</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wide">Margins</span>
                  <select value={documentStyle?.margins || 'standard'} onChange={(e) => updateDocumentStyle({ margins: e.target.value })} className="bg-zinc-900 border border-zinc-700 text-xs font-medium text-zinc-300 rounded-lg px-2 py-1 outline-none cursor-pointer hover:bg-zinc-800 transition-colors">
                      <option value="compact">Narrow</option>
                      <option value="standard">Normal</option>
                      <option value="spacious">Wide</option>
                  </select>
                </div>
            </div>}
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-auto relative custom-scrollbar">
        {(exportError||exported&&exportMatches(exported.version))&&<div className="mx-auto max-w-xl px-3 pt-2"><FeedbackPanel source="pdf" initialCategory={exportError?"pdf":null} label={exportError?"Report a PDF problem":"Give PDF feedback"} question="How was your PDF experience?"/></div>}
        <PdfPreview data={resumeData} style={documentStyle} template={activeResume.templateName} getBlob={getBlob} zoom={zoom}/>
      </div>
      <TemplateSelector isOpen={showTemplates} onClose={() => setShowTemplates(false)} />
    </div>
  );
};