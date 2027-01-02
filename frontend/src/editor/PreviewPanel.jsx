import {exportIssues} from '../utils/resumeQuality.js';
import { useShallow } from 'zustand/react/shallow';
import React, { useState, useEffect, useRef } from 'react';
import { useResumeStore } from '../store/useResumeStore';
import { Share2, LayoutTemplate, SlidersHorizontal, ZoomIn, Minimize2 } from 'lucide-react';
import { TemplateSelector } from './TemplateSelector';
import { PdfActions } from './PdfActions';
import { pdfFilename } from '../utils/pdfFilename';
import './pdfWorkspace.css';
import FeedbackPanel from '../components/FeedbackPanel';


import {PdfPreview,usePdfFile} from './PdfPreview';

export const PreviewPanel = ({mobile=false, visible=true}) => {
  const { activeResume, toggleResumeVisibility, sharingId, shareError, documentStyle, updateDocumentStyle } = useResumeStore(useShallow(s => ({
    activeResume: s.activeResume,
    toggleResumeVisibility: s.toggleResumeVisibility,
    sharingId: s.sharingId,
    shareError: s.shareError,
    documentStyle: s.documentStyle,
    updateDocumentStyle: s.updateDocumentStyle,
  })));
  const [showTemplates, setShowTemplates] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [zoom,setZoom]=useState(false);
  // Skip background PDF work when a phone user is editing in another tab.
  const file = usePdfFile(visible ? activeResume?.resumeData : null, activeResume?.templateName, documentStyle);
  const shareRef = useRef(null);
  useEffect(() => {
    if (!showShareMenu) return;
    const outside = event => { if (!shareRef.current?.contains(event.target)) setShowShareMenu(false); };
    const escape = event => { if (event.key === 'Escape') setShowShareMenu(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [showShareMenu]);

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

  return (
    <div className="pdf-workspace">
      {shareError?.id === activeResume._id && <div role="alert" className="shrink-0 bg-red-950 text-red-100 text-xs px-4 py-2">
        {shareError.message} <button type="button" className="underline font-semibold" onClick={()=>{setShowShareMenu(true);changeSharing();}} disabled={!!sharingId}>Retry sharing change</button>
      </div>}
      <div className="pdf-toolbar">
        <div className="pdf-controls">
          <button type="button" className="pdf-tool" aria-label="Choose template" title="Choose template" onClick={()=>setShowTemplates(true)}>
            <LayoutTemplate size={16}/><span>Templates</span>
          </button>
          <button type="button" className="pdf-tool" aria-label="Formatting" title="Formatting" aria-expanded={settingsOpen}
            onClick={()=>setSettingsOpen(x=>!x)}><SlidersHorizontal size={16}/><span>Formatting</span></button>
          <button type="button" className="pdf-tool" aria-label={zoom?'Fit page':'Zoom in'} title={zoom?'Fit page':'Zoom in'}
            aria-pressed={zoom} onClick={()=>setZoom(x=>!x)}>
            {zoom?<Minimize2 size={16}/>:<ZoomIn size={16}/>}<span>{zoom?'Fit page':'Zoom in'}</span>
          </button>
          <div ref={shareRef} className="relative">
            <button type="button" className="pdf-tool" aria-label="Share" title="Public link" aria-expanded={showShareMenu}
              onClick={()=>setShowShareMenu(x=>!x)}><Share2 size={16}/><span>{activeResume.isPublic?'Shared':'Share'}</span></button>
            {showShareMenu && (
                <div className="pdf-share absolute mt-2 w-56 bg-[#18181b] border border-zinc-800 rounded-xl shadow-xl overflow-hidden z-50">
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
                            <p className="text-xs text-zinc-300 text-center font-medium">Enable sharing to generate link.</p>
                        )}
                    </div>
                </div>
            )}
        </div>
        </div>
        <div className="pdf-actions">
          <PdfActions file={file} filename={pdfFilename(activeResume.title,resumeData)} mobile={mobile} approved={!incomplete}/>
        </div>
        {incomplete && <p role="status" className="pdf-notice">Add {issues.join(' and ')} before downloading.</p>}
        {settingsOpen && <div className="pdf-format">
          <label>Font<select value={documentStyle?.fontFamily || 'Times-Roman'} onChange={e=>updateDocumentStyle({fontFamily:e.target.value})}>
            <option value="Times-Roman">Classic serif</option><option value="Helvetica">Modern sans</option>
          </select></label>
          <label>Size (pt)<select value={Math.min(18,Math.max(8,Number(documentStyle?.fontSize)||10))}
            onChange={e=>updateDocumentStyle({fontSize:Number(e.target.value)})}>
            {Array.from({length:21},(_,i)=>8+i/2).map(n=><option key={n}>{n}</option>)}
          </select></label>
          <label>Spacing<select value={documentStyle?.lineSpacing || 'standard'} onChange={e=>updateDocumentStyle({lineSpacing:e.target.value})}>
            <option value="tight">Tight</option><option value="standard">Normal</option><option value="loose">Loose</option>
          </select></label>
          <label>Margins<select value={documentStyle?.margins || 'standard'} onChange={e=>updateDocumentStyle({margins:e.target.value})}>
            <option value="compact">Narrow</option><option value="standard">Normal</option><option value="spacious">Wide</option>
          </select></label>
        </div>}
      </div>
      <div className="pdf-scroll custom-scrollbar" tabIndex={0} role="region" aria-label="Resume preview">
        <PdfPreview file={file} zoom={zoom}/>
        <div className="mx-auto max-w-xl p-3"><FeedbackPanel source="pdf" initialCategory={file.failed?'pdf':null} label="Give PDF feedback" question="How was your PDF experience?"/></div>
      </div>
      <TemplateSelector isOpen={showTemplates} onClose={() => setShowTemplates(false)} />
    </div>
  );
};