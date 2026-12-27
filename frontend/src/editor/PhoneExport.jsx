import React, { useEffect, useState } from 'react';
import { Download, Share2 } from 'lucide-react';

// Prepare the exact preview ahead of the touch. iOS requires the actual share or
// download to start synchronously from a user action.
export function PhoneExport({ data, layout, template, getBlob, filename, approved, busy }) {
  const [ready, setReady] = useState(null);
  const [failed, fail] = useState(false);
  const [retry, again] = useState(0);
  const [hint, setHint] = useState('');
  useEffect(() => {
    let active = true,
      url;
    setReady(null);
    fail(false);
    setHint('');
    if (!approved) return;
    getBlob({ data, style: layout, template })
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setReady({ url, blob, data, layout, template });
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [approved, data, layout, template, getBlob, retry]);
  const available =
    approved && ready?.data === data && ready.layout === layout && ready.template === template;
  const action =
    'flex-1 min-h-11 rounded-lg bg-cyan-700 px-2 text-white text-sm font-semibold inline-flex items-center justify-center gap-1';
  if (!available || busy)
    return (
      <button
        type="button"
        className={action + ' disabled:opacity-50'}
        disabled={!failed || busy || !approved}
        onClick={() => again((n) => n + 1)}
      >
        {approved ? (failed ? 'Retry PDF' : 'Preparing…') : 'Download PDF'}
      </button>
    );
  let files;
  try {
    if (navigator.share && navigator.canShare) {
      const file = new File([ready.blob], filename, { type: 'application/pdf' });
      if (navigator.canShare({ files: [file] })) files = [file];
    }
  } catch {
    /* Browser supports links only. */
  }
  async function share() {
    setHint('');
    try {
      await navigator.share({ files });
    } catch (e) {
      if (e.name !== 'AbortError')
        setHint('Sharing is unavailable. Download the PDF or open it in your browser.');
    }
  }
  return (
    <>
      <a className={action} href={ready.url} download={filename}>
        <Download size={16} />
        Download PDF
      </a>
      <div className="w-full flex gap-3 justify-center items-center text-sm font-semibold text-cyan-800">
        <a
          href={ready.url}
          className="min-h-11 inline-flex items-center px-3"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open PDF
        </a>
        {files && (
          <button type="button" className="min-h-11 inline-flex items-center gap-2 px-3" onClick={share}>
            <Share2 size={16} />
            Share PDF
          </button>
        )}
      </div>
      {hint && (
        <p role="status" className="text-xs">
          {hint}
        </p>
      )}
    </>
  );
}
