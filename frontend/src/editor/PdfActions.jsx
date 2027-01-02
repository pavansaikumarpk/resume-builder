import React, { useState } from 'react';
import { Download, Share2, ExternalLink } from 'lucide-react';

// A real link keeps the tap inside the browser's user activation window.
// Never start a download from an asynchronous callback.
export function PdfActions({file, filename, approved, mobile, busy=false}) {
  const [hint, setHint] = useState(null);
  if (!approved || busy || !file.url) return (
    <button type="button" className="pdf-primary" disabled>
      <Download size={15}/>{approved && !busy && !file.url && !file.failed ? 'Preparing…' : 'Download PDF'}
    </button>
  );
  let files;
  try {
    if (mobile && navigator.share && navigator.canShare) {
      const pdf = new File([file.blob], filename, { type: 'application/pdf' });
      if (navigator.canShare({files:[pdf]})) files = [pdf];
    }
  } catch { /* Links remain available without file sharing. */ }
  async function share() {
    setHint(null);
    try { await navigator.share({files}); }
    catch (e) { if (e.name !== 'AbortError') setHint(file.url); }
  }
  return <>
    <a className="pdf-primary" href={file.url} download={filename} onClick={file.onUse}>
      <Download size={15}/>Download PDF
    </a>
    <a className="pdf-tool pdf-open" aria-label="Open PDF" title="Open PDF in a new tab"
      onClick={file.onUse} href={file.url} target="_blank" rel="noopener noreferrer">
      <ExternalLink size={16}/><span>Open PDF</span>
    </a>
    {files && <button type="button" className="pdf-tool" onClick={share} aria-label="Share PDF" title="Share PDF">
      <Share2 size={16}/><span>Share PDF</span>
    </button>}
    {hint === file.url && <span role="status" className="text-xs">Sharing unavailable. Try Open PDF.</span>}
  </>;
}
