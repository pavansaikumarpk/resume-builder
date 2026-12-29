import React, {useEffect, useRef, useState} from 'react';

async function generate({data,template,style}) {
  const [{pdf},{ResumePDF}] = await Promise.all([
    import('@react-pdf/renderer'), import('../components/pdf/ResumePDF')
  ]);
  const blob = await pdf(<ResumePDF data={data} templateName={template} documentStyle={style}/>).toBlob();
  if (!blob.size) throw Error('Empty PDF');
  return blob;
}

// A manual download and the debounced preview share one in-flight render.
export function useDocumentBlob() {
  const latest = useRef(null);
  return React.useCallback(version => {
    const cached = latest.current;
    if (cached && ['data','template','style'].every(k => cached.version[k] === version[k])) return cached.promise;
    const promise = generate(version);
    latest.current = {version,promise};
    promise.catch(() => { if (latest.current?.promise === promise) latest.current = null; });
    return promise;
  }, []);
}

function Page({doc,number,zoom,onError}) {
  const canvas = useRef(null);
  useEffect(() => {
    const element=canvas.current;
    let task, disposed=false;
    async function paint() {
      const page=await doc.getPage(number);
      if (disposed) return;
      const viewport=page.getViewport({scale:2});
      element.width=Math.ceil(viewport.width);
      element.height=Math.ceil(viewport.height);
      task=page.render({canvas:element,viewport});
      await task.promise;
      if (!disposed) element.dataset.ready='true';
    }
    // Avoid allocating a full-resolution bitmap for every off-screen page.
    const observer=new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting) {
        observer.disconnect();
        paint().catch(()=>{if(!disposed)onError(true);});
      }
    },{rootMargin:'350px'});
    observer.observe(element);
    return ()=>{disposed=true;observer.disconnect();task?.cancel();element.width=0;element.height=0;};
  },[doc,number,onError]);
  return <canvas ref={canvas} role="img" aria-label={`PDF page ${number} of ${doc.numPages}`}
    className="block mx-auto mb-4 shadow-lg bg-white" style={{width:zoom?794:'100%',maxWidth:zoom?'none':880,aspectRatio:'595/842'}}/>;
}

export function PdfPreview({data,template,style,getBlob,zoom,onPages,delay=450}) {
  const callback=useRef(onPages);
  callback.current=onPages;
  // Own one worker per mounted preview. PDF.js releases each document
  // independently when an explicit worker is supplied to getDocument.
  const workerRef=useRef(null);
  useEffect(()=>()=>{
    const worker=workerRef.current;
    workerRef.current=null;
    worker?.destroy();
  },[]);
  // A layout or AI update retires its canvas before the old PDF is destroyed.
  // Stale observers and failed renders must never overwrite a newer preview.
  const [attempt,retry]=useState(0);
  const version=React.useMemo(()=>({data,template,style}),[data,template,style,getBlob,delay,attempt]);
  const [rendered,setDoc]=useState(null);
  const doc=rendered?.version===version?rendered.pdf:null;
  const [failed,setFailed]=useState(null);
  const onError=React.useCallback(()=>setFailed(version),[version]);
  useEffect(()=>{
    let cancelled=false, load;

    async function render(){
      const [blob,pdfjs,worker]=await Promise.all([
        getBlob({data,template,style}),
        import('pdfjs-dist/legacy/build/pdf.mjs'),
        import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
      ]);
      const bytes=await blob.arrayBuffer();
      if(cancelled)return;
      pdfjs.GlobalWorkerOptions.workerSrc=worker.default;
      const renderer=workerRef.current ??= new pdfjs.PDFWorker();
      try {
        await renderer.promise;
      } catch (error) {
        if(workerRef.current===renderer){
          workerRef.current=null;
          renderer.destroy();
        }
        throw error;
      }
      if(cancelled)return;
      load=pdfjs.getDocument({worker:renderer,data:new Uint8Array(bytes),useSystemFonts:true,isEvalSupported:false});
      const pdf=await load.promise;
      if(!cancelled){setDoc({pdf,version});callback.current?.(pdf.numPages);}
    }
    const timer=setTimeout(()=>render().catch(()=>{if(!cancelled)onError();}),delay);
    return ()=>{cancelled=true;clearTimeout(timer);load?.destroy().catch(()=>{});};
  },[version,onError,data,template,style,getBlob,delay]);
  if(failed===version)return <div role="alert" className="p-4 text-center text-sm text-red-200">
    Preview unavailable. <button type="button" onClick={()=>retry(n=>n+1)} className="underline p-3">Retry preview</button>
  </div>;
  return <div className="p-3">
    <p role="status" className="pb-2 text-center text-xs text-zinc-300">
      {!doc?'Updating PDF…':doc.numPages===1?'1 page':doc.numPages+' pages'}
    </p>
    {doc && <div key={doc.loadingTask.docId}>
      {Array.from({length:doc.numPages},(_,i)=><Page key={i} doc={doc} number={i+1} zoom={zoom} onError={onError}/>)}
    </div>}
  </div>;
}
