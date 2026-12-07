import React, { useState, useEffect, useRef } from 'react';
import { useResumeStore } from '../store/useResumeStore';
import { Download, Share2, FileText } from 'lucide-react';
import { TemplateSelector } from './TemplateSelector';
import {reportEvent} from '../utils/telemetry.js';
import FeedbackPanel from '../components/FeedbackPanel';


const ScaledA4Viewer=({children,zoom=false})=>{
 const containerRef=useRef(null),pageRef=useRef(null);
 const [width,setWidth]=useState(0),[height,setHeight]=useState(1123);
 useEffect(()=>{
  const measure=()=>{
   const w=containerRef.current?.clientWidth||0;
   if(w>0)setWidth(w);
   const h=pageRef.current?.offsetHeight||1123;
   setHeight(Math.max(1123,h));
  };
  measure();
  if(typeof ResizeObserver==='undefined'){window.addEventListener('resize',measure);return()=>window.removeEventListener('resize',measure);}
  const observer=new ResizeObserver(measure);
  if(containerRef.current)observer.observe(containerRef.current);
  if(pageRef.current)observer.observe(pageRef.current);
  return()=>observer.disconnect();
 },[]);
 const scale=zoom?1:Math.min(1.1,Math.max(0.2,((width||320)-24)/794));
 const scaledWidth=794*scale;
 return <div ref={containerRef} className="w-full py-4">
  <div className="relative mx-auto overflow-hidden" style={{width:scaledWidth,height:height*scale,marginLeft:scaledWidth>width?12:undefined}}>
   <div ref={pageRef} className="absolute left-0 top-0 bg-white shadow-lg rounded-sm" style={{width:794,minHeight:1123,transform:'scale('+scale+')',transformOrigin:'top left',paddingBottom:50,boxSizing:'border-box'}}>
    {children}
   </div>
  </div>
 </div>;
};

const renderSkillText = (text) => {
    if (typeof text === 'string' && text.includes(':')) {
      const parts = text.split(':');
      return <><span style={{ fontWeight: 'bold', color: '#000' }}>{parts[0]}:</span>{parts.slice(1).join(':')}</>;
    }
    return typeof text === 'string' ? text : '';
};

const formatDates = (start, end) => {
    if (start && end) return `${start} - ${end}`;
    return start || end || '';
};

const DynamicTemplate = ({ data, documentStyle, templateName }) => {
    const harvard=templateName==='harvard-ats',latex=templateName==='latex-classic';
    const personal = data.personalInfo || data.personalDetails || {};
    const sections = data.sections || [];
    const fullName = personal.name || `${personal.firstName || ''} ${personal.lastName || ''}`.trim() || 'Your Name';
    
    const lineSpacingMap = { tight: '1.15', standard: '1.25', loose: '1.4' };
    const marginMap = { compact: '32px', standard: '48px', spacious: '64px' };

    const currentFontSize = `${documentStyle?.fontSize || 10}pt`;
    const currentFontFamily = documentStyle?.fontFamily === 'Helvetica' ? 'Helvetica, Arial, sans-serif' : '"Times New Roman", Times, serif';
    const currentLineHeight = lineSpacingMap[documentStyle?.lineSpacing] || '1.25';
    const currentPadding = marginMap[documentStyle?.margins] || '36px 46px';

    let titleStyle = {
        fontSize: '1.2em', 
        fontWeight: 'bold', 
        borderBottom: latex?'2px solid #000':'1px solid #000',
        borderTop: harvard?'1px solid #000':undefined,
        textAlign: harvard?'center':'left', 
        paddingBottom: '2px', 
        marginBottom: '4px', 
        marginTop: '10px', 
        color: '#000',
        textTransform: 'uppercase'
    };

    return (
      <div id="resume-render-container" style={{ 
          fontFamily: currentFontFamily, 
          fontSize: currentFontSize, 
          color: '#000', 
          width: '100%', 
          boxSizing: 'border-box', 
          lineHeight: currentLineHeight, 
          padding: currentPadding 
      }}>
        <div className="resume-section" style={{ textAlign: 'center', marginBottom: '8px' }}>
          <div style={{ fontSize: '2.4em', fontWeight: 'bold', color: '#000', textTransform: latex?'none':'uppercase', letterSpacing: templateName==='jakes-resume'?'1px':'normal', marginBottom: '24px' }}>
            {fullName}
          </div>
          <div style={{ fontSize: '0.95em', color: '#000', textAlign: 'center', lineHeight: '1.4', marginBottom: '8px' }}>
            {[personal.phone, personal.email, personal.linkedin?(personal.linkedinLabel||'LinkedIn'):'', personal.github?(personal.githubLabel||'GitHub'):'', personal.location].filter(Boolean).join('\u00A0\u00A0\u00A0|\u00A0\u00A0\u00A0')}
          </div>
        </div>

        {sections.map(section => {
          if (section.key === 'personalDetails') return null;
          
          if (section.key === 'summary' && data.summary) return (
            <div key={section.key} className="resume-section" style={{ marginBottom: '6px' }}>
              <div style={titleStyle}>{section.title}</div>
              <div style={{ textAlign: 'justify', paddingLeft: '4px' }}>{data.summary}</div>
            </div>
          );
          
          if (section.key === 'education' && data.education?.length > 0) return (
            <div key={section.key} className="resume-section" style={{ marginBottom: '6px' }}>
              <div style={titleStyle}>{section.title}</div>
              {data.education.map((edu, i) => (
                <div key={i} style={{ marginBottom: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontWeight: 'bold', color: '#000', fontSize: '1.05em' }}>
                    <span>{edu.institution}</span>
                    <span style={{ fontWeight: 'normal', fontSize: '0.95em', whiteSpace: 'nowrap' }}>{edu.location || ''}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontStyle: 'italic', color: '#000' }}>
                    <span>{edu.degree} {edu.fieldOfStudy ? `in ${edu.fieldOfStudy}` : ''}</span>
                    <span>{formatDates(edu.startDate, edu.endDate)}</span>
                  </div>
                </div>
              ))}
            </div>
          );

          if (section.key === 'experience' && data.experience?.length > 0) return (
            <div key={section.key} className="resume-section" style={{ marginBottom: '6px' }}>
              <div style={titleStyle}>{section.title}</div>
              {data.experience.map((exp, i) => (
                <div key={i} style={{ marginBottom: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontWeight: 'bold', color: '#000', fontSize: '1.05em' }}>
                    <span>{exp.position || exp.title || exp.jobTitle}</span>
                    <span style={{ fontWeight: 'normal', fontSize: '0.95em', whiteSpace: 'nowrap' }}>{formatDates(exp.startDate, exp.endDate)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontStyle: 'italic', marginBottom: '2px', color: '#000' }}>
                    <span>{exp.company}</span>
                    {exp.location && <span>{exp.location}</span>}
                  </div>
                  {exp.description && (
                    <ul style={{ margin: '2px 0 0 0', paddingLeft: '24px', listStyleType: 'none' }}>
                      {(Array.isArray(exp.description) ? exp.description : [exp.description]).filter(Boolean).map((d, j) => (
                        <li key={j} style={{ position: 'relative', marginBottom: '2px' }}>
                           <span style={{ position: 'absolute', left: '-14px' }}>•</span>{d}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          );
          
          if (section.key === 'projects' && data.projects?.length > 0) return (
            <div key={section.key} className="resume-section" style={{ marginBottom: '6px' }}>
              <div style={titleStyle}>{section.title}</div>
              {data.projects.map((proj, i) => (
                <div key={i} style={{ marginBottom: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span style={{ fontWeight: 'bold', color: '#000', fontSize: '1.05em' }}>{proj.name || proj.title}</span>
                    {proj.date && <span style={{ fontSize: '0.95em' }}>{proj.date}</span>}
                  </div>
                  {proj.subtitle && (
                      <div style={{ fontStyle: 'italic', marginBottom: '2px', color: '#000' }}>{proj.subtitle}</div>
                  )}
                  {proj.description && (
                    <ul style={{ margin: '2px 0 0 0', paddingLeft: '24px', listStyleType: 'none' }}>
                      {(Array.isArray(proj.description) ? proj.description : [proj.description]).filter(Boolean).map((d, j) => (
                         <li key={j} style={{ position: 'relative', marginBottom: '2px' }}>
                            <span style={{ position: 'absolute', left: '-14px' }}>•</span>{d}
                         </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          );
          
          if (section.key === 'skills' && data.skills?.length > 0) return (
            <div key={section.key} className="resume-section" style={{ marginBottom: '6px' }}>
              <div style={titleStyle}>{section.title}</div>
              <div style={{ paddingLeft: '4px' }}>
                {(Array.isArray(data.skills) ? data.skills : [data.skills]).filter(Boolean).map((skillGroup, j) => {
                  if (typeof skillGroup === 'object' && skillGroup.category) {
                    const skillNames = (skillGroup.items || []).map(item => typeof item === 'string' ? item : item.name).filter(Boolean).join(', ');
                    return (
                      <div key={j} style={{ marginBottom: '2px' }}>
                        <span style={{ fontWeight: 'bold', color: '#000' }}>{skillGroup.category}: </span>{skillNames}
                      </div>
                    );
                  }
                  return <div key={j} style={{ marginBottom: '2px' }}>{renderSkillText(skillGroup)}</div>;
                })}
              </div>
            </div>
          );
          
          if (section.isCustom && (
            section.type === 'text'
              ? Boolean(data[section.key])
              : Array.isArray(data[section.key]) && data[section.key].length > 0
          )) return (
            <div key={section.key} className="resume-section" style={{ marginBottom: '6px' }}>
              <div style={titleStyle}>{section.title}</div>
              {section.type === 'text' ? (
                <div style={{ whiteSpace: 'pre-wrap', paddingLeft: '4px' }}>{data[section.key]}</div>
               ) : section.type === 'bullets' ? (
                <div>
                  {data[section.key].map((point, index) => {
                    const pointText = typeof point === 'string' ? point : (point?.text || '');
                    const pointDate = typeof point === 'object' ? (point.date || '') : '';
                    return pointText.trim() || pointDate ? (
                      <div key={index} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '3px' }}>
                        <div style={{ position: 'relative', paddingLeft: '14px', flex: 1 }}>
                          <span style={{ position: 'absolute', left: 0 }}>•</span>{pointText}
                        </div>
                        {pointDate && <span style={{ whiteSpace: 'nowrap' }}>{pointDate}</span>}
                      </div>
                    ) : null;
                  })}
                </div>
              ) : (
                section.title.toLowerCase() === 'languages' ? (
                  <div style={{ paddingLeft: '4px' }}>{data[section.key].map(lang => typeof lang === 'string' ? lang : (lang.bulletPoints || []).join(' ')).join(' | ')}</div>
                ) : (
                  data[section.key].map((item, i) => (
                    <div key={i} style={{ marginBottom: '8px' }}>
                      {(item.title || item.date) && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontWeight: 'bold', color: '#000' }}>
                          <span>{item.title || ''}</span>
                          <span style={{ fontWeight: 'normal', whiteSpace: 'nowrap', fontSize: '0.95em' }}>{item.date || ''}</span>
                        </div>
                      )}
                      {item.bulletPoints && (
                        <ul style={{ margin: (item.title || item.date) ? '2px 0 0 0' : '0', paddingLeft: '24px', listStyleType: 'none' }}>
                          {(Array.isArray(item.bulletPoints) ? item.bulletPoints : [item.bulletPoints]).filter(Boolean).map((bullet, bulletIndex) => (
                            <li key={bulletIndex} style={{ position: 'relative', marginBottom: '2px' }}>
                              <span style={{ position: 'absolute', left: '-14px' }}>•</span>{bullet}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))
                )
              )}
            </div>
          );
          return null;
        })}
      </div>
    );
};

export const PreviewPanel = ({mobile=false}) => {
  const { activeResume, toggleResumeVisibility, documentStyle, updateDocumentStyle } = useResumeStore();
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
  const { resumeData, templateName = 'jakes-resume' } = activeResume;

  const handleCopyLink = () => {
    const url = `${window.location.origin}/p/${activeResume.slug}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload=async()=>{
    if(exportPending.current)return;
    exportPending.current=true;
    const started=performance.now(),version=currentVersion.current;
    setIsExporting(true);setExportError('');setExported(null);
    try{
      const [{pdf},{ResumePDF}]=await Promise.all([import('@react-pdf/renderer'),import('../components/pdf/ResumePDF')]);
      const blob=await pdf(<ResumePDF data={resumeData} templateName={templateName} documentStyle={documentStyle}/>).toBlob();
      if(!blob.size)throw Error('Empty PDF');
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
      <div className="shrink-0 w-full flex justify-center z-20 px-2 pt-2">
        <div className="bg-[#18181b] rounded-xl border border-zinc-800 p-2 flex flex-col gap-2 w-full max-w-2xl">
            <div className="flex flex-wrap items-center justify-between w-full gap-2 px-1">
                <div className="flex items-center gap-2">
                    <span className="hidden md:inline text-zinc-400 text-xs font-semibold uppercase tracking-wider">Quick preview</span>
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
                                    <input type="checkbox" checked={activeResume.isPublic} onChange={() => toggleResumeVisibility(activeResume._id, activeResume.isPublic)} className="accent-indigo-500 w-4 h-4 cursor-pointer" />
                                </div>
                                <div className="p-3">
                                    {activeResume.isPublic ? (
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
                    <button onClick={handleDownload} disabled={isExporting} className="flex-1 sm:flex-none justify-center min-h-10 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-2 rounded-xl shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-70">
                        <Download size={14}/> <span>{isExporting ? 'Preparing…' : mobile?'Prepare PDF':'Download PDF'}</span>
                    </button>
                </div>
            </div>
            {exportError&&<p role="alert" className="text-xs text-red-200 p-1">{exportError}</p>}
            {exported&&exportMatches(exported.version)&&<div className="flex flex-wrap gap-2 items-center rounded-lg bg-zinc-900 p-2 text-xs text-zinc-200">
              <span>PDF ready.</span>
              <a className="rounded-md bg-indigo-600 px-3 py-2 font-semibold text-white" href={exported.url} download={exported.filename} onClick={()=>reportEvent('pdf_download_click')}>Save PDF</a>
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
        <p className="px-3 pt-2 text-center text-[11px] text-zinc-400">Quick layout preview. Prepare PDF to inspect exact fonts, spacing and pagination.</p>
        <ScaledA4Viewer zoom={zoom}>
          <DynamicTemplate data={resumeData} documentStyle={documentStyle || {}} templateName={templateName}/>
        </ScaledA4Viewer>
      </div>
      <TemplateSelector isOpen={showTemplates} onClose={() => setShowTemplates(false)} />
    </div>
  );
};