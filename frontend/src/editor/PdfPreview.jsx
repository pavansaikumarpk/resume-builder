import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight} from 'lucide-react';
import {reportEvent} from '../utils/telemetry.js';

const viewer = () => Promise.all([
  import('pdfjs-dist/legacy/build/pdf.mjs'),
  import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
]);

// One immutable file per revision. The old preview may remain visible during
// typing, but old download links must disappear in the very same render.
export function usePdfFile(data, template, style, delay = 240) {
  const [attempt, setAttempt] = useState(0);
  const revision = useMemo(() => ({data, template, style}), [data, template, style, attempt]);
  const [result, setResult] = useState(null);
  const first = useRef(true);
  useEffect(() => {
    if (!data) { first.current = true; return; }
    let cancelled = false, url, used = false;
    async function build() {
      first.current = false;
      const start = performance.now();
      // Viewer failures must not prevent generating the downloadable file.
      viewer().catch(() => {});
      try {
        const [{pdf}, {ResumePDF}] = await Promise.all([
          import('@react-pdf/renderer'), import('../components/pdf/ResumePDF')
        ]);
        if (cancelled) return;
        const blob = await pdf(<ResumePDF data={data} templateName={template} documentStyle={style}/>).toBlob();
        if (cancelled) return;
        if (!blob.size) throw Error('Empty PDF');
        url = URL.createObjectURL(blob);
        const elapsed = performance.now() - start;
        setResult({revision, blob, url, onUse: () => {
          if (!used) reportEvent('pdf_generate', 'ok', elapsed);
          used = true;
        }});
      } catch {
        if (!cancelled) {
          setResult({revision, failed:true});
          reportEvent('pdf_generate','client_error',performance.now()-start);
        }
      }
    }
    const timer = setTimeout(build, first.current ? 0 : delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (!url) return;
      // Leave a clicked URL alive long enough for Safari to hand it to Files.
      if (used) setTimeout(() => URL.revokeObjectURL(url), 60000);
      else URL.revokeObjectURL(url);
    };
  }, [revision, data, template, style, delay]);
  return {...(result?.revision === revision ? result : {}), retry: () => setAttempt(n => n+1)};
}

function Page({doc, number, onError}) {
  const canvas = useRef(null);
  useEffect(() => {
    const element = canvas.current;
    let task, disposed = false;
    async function paint() {
      const page = await doc.getPage(number);
      if (disposed) return;
      const viewport = page.getViewport({scale:2});
      element.width = Math.ceil(viewport.width);
      element.height = Math.ceil(viewport.height);
      task = page.render({canvas:element, viewport});
      await task.promise;
      if (!disposed) element.dataset.ready = 'true';
    }
    const start = () => paint().catch(() => { if (!disposed) onError(doc); });
    let observer;
    if (typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          start();
        }
      }, {rootMargin:'350px'});
      observer.observe(element);
    } else start();
    return () => {
      disposed = true;
      observer?.disconnect();
      task?.cancel();
      element.width = element.height = 0;
    };
  }, [doc, number, onError]);
  return <canvas ref={canvas} role="img" aria-label={`PDF page ${number} of ${doc.numPages}`}
    className="block w-full mb-4 shadow-md bg-white" style={{aspectRatio:'595/842'}}/>;
}

function PageNavigation({paper, count, updating, zoom}) {
  const [number,setNumber] = useState(1);
  const bar = useRef(null);
  useEffect(() => {
    if (count < 2) return;
    const scroller = bar.current.closest('.pdf-scroll');
    const pages = paper.current;
    const sync = () => {
      // A4 sheets share a height. Use their actual pitch including the gap.
      const pitch = pages.children[1].offsetTop - pages.children[0].offsetTop;
      if (!pitch) return;
      const offset = bar.current.getBoundingClientRect().bottom - pages.getBoundingClientRect().top;
      setNumber(Math.max(1,Math.min(count,1+Math.floor((offset+scroller.clientHeight/2)/pitch))));
    };
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(sync) : null;
    resize?.observe(pages);
    scroller.addEventListener('scroll',sync,{passive:true});
    sync();
    return () => {
      resize?.disconnect();
      scroller.removeEventListener('scroll',sync);
    };
  }, [count,paper,zoom]);
  const go = target => {
    const scroller = bar.current.closest('.pdf-scroll');
    const page = paper.current.children[target-1];
    if (!page) return;
    scroller.scrollTop += page.getBoundingClientRect().top - bar.current.getBoundingClientRect().bottom;
  };
  return <div ref={bar} className="pdf-page-count">
    {count>1 && <button type="button" aria-label="Previous page" disabled={number<=1} onClick={()=>go(number-1)}><ChevronLeft size={16}/></button>}
    <span role="status">{updating ? (count ? 'Updating PDF…' : 'Preparing PDF…') : count===1 ? '1 page' : `Page ${number} of ${count}`}</span>
    {count>1 && <button type="button" aria-label="Next page" disabled={number>=count} onClick={()=>go(number+1)}><ChevronRight size={16}/></button>}
  </div>;
}

export function PdfPreview({file, zoom, onPages}) {
  const paper = useRef(null);
  const callback = useRef(onPages);
  callback.current = onPages;
  const workerRef = useRef(null);
  const current = useRef(null);
  const [rendered,setDoc] = useState(null);
  const [failed,setFailed] = useState(null);
  const [attempt,retry] = useState(0);
  const blob = file.blob;
  const onError = useCallback(doc => {
    if (current.current?.pdf === doc) setFailed(current.current.blob);
  }, []);
  useEffect(() => () => {
    current.current?.load.destroy().catch(() => {});
    current.current = null;
    workerRef.current?.destroy();
    workerRef.current = null;
  }, []);
  useEffect(() => {
    if (!blob) return;
    let cancelled = false, load;
    async function render() {
      const [[pdfjs,worker],bytes] = await Promise.all([viewer(),blob.arrayBuffer()]);
      if (cancelled) return;
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const renderer = workerRef.current ??= new pdfjs.PDFWorker();
      try {
        await renderer.promise;
      } catch (error) {
        if (workerRef.current === renderer) {
          workerRef.current = null;
          renderer.destroy();
        }
        throw error;
      }
      if (cancelled) return;
      load = pdfjs.getDocument({worker:renderer,data:new Uint8Array(bytes),useSystemFonts:true,isEvalSupported:false});
      const pdf = await load.promise;
      if (cancelled) return;
      const previous = current.current;
      current.current = {pdf,load,blob};
      setDoc(current.current);
      previous?.load.destroy().catch(() => {});
      callback.current?.(pdf.numPages);
    }
    render().catch(() => { if (!cancelled) setFailed(blob); });
    return () => {
      cancelled = true;
      if (load && current.current?.load !== load) load.destroy().catch(() => {});
    };
  }, [blob,attempt]);
  if (file.failed || (blob && failed === blob)) return (
    <div role="alert" className="m-4 rounded-lg bg-white p-4 text-center text-sm text-slate-800">
      {file.failed ? 'Could not build the PDF.' : 'Preview unavailable. The PDF file is still available after review.'}
      <button type="button" className="underline p-3" onClick={() => {
        setFailed(null);
        if (file.failed) file.retry();
        else retry(n => n+1);
      }}>{file.failed ? 'Retry PDF' : 'Retry preview'}</button>
    </div>
  );
  const doc = rendered?.pdf;
  const updating = !blob || rendered?.blob !== blob;
  return <div className="pdf-pages" aria-busy={updating}>
    <PageNavigation key={doc?.loadingTask.docId} paper={paper} count={doc?.numPages || 0} updating={updating} zoom={zoom}/>
    {doc ? <div ref={paper} key={'pages-'+doc.loadingTask.docId} className="pdf-paper" style={{width: zoom ? 'max(794px, 125%)' : '100%', maxWidth:zoom?'none':830}}>
      {Array.from({length:doc.numPages},(_,i) =>
        <Page key={i} doc={doc} number={i+1} onError={onError}/>)}
    </div> : <div className="pdf-placeholder" aria-hidden="true"/>}
  </div>;
}
