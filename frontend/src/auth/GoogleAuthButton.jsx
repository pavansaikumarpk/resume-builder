import React,{useEffect,useRef,useState} from 'react';
import {GoogleLogin,GoogleOAuthProvider} from '@react-oauth/google';
import {ExternalLink,Copy,AlertCircle} from 'lucide-react';
import {classifyBrowser} from '../utils/browserContext.js';
import {reportEvent} from '../utils/telemetry.js';

const clientId=import.meta.env.VITE_GOOGLE_CLIENT_ID;
const configured=typeof clientId==='string'&&clientId.endsWith('.apps.googleusercontent.com');
export function GoogleAuthButton({onSuccess,onError,mode='login',disabled=false}){
 const embedded=classifyBrowser(navigator.userAgent,navigator.maxTouchPoints).inApp;
 const root=useRef(null),reported=useRef(false);
 const [width,setWidth]=useState(0),[scriptFailed,setScriptFailed]=useState(false),[copied,setCopied]=useState(false);
 const url=window.location.origin+(mode==='signup'?'/signup':'/login');
 useEffect(()=>{
  if(!root.current)return;
  const measure=()=>setWidth(Math.min(350,Math.floor(root.current?.clientWidth||0)));
  measure();
  if(typeof ResizeObserver==='undefined'){window.addEventListener('resize',measure);return()=>window.removeEventListener('resize',measure);}
  const observer=new ResizeObserver(measure);observer.observe(root.current);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{if(embedded&&!reported.current){reported.current=true;reportEvent('google_embedded_notice');}},[embedded]);
 const copy=async()=>{
  try{await navigator.clipboard.writeText(url);setCopied(true);}
  catch{setCopied(false);root.current?.querySelector('input')?.select();}
 };
 const fail=()=>{setScriptFailed(true);reportEvent('google_sdk_error','client_error');};
 return <div ref={root} className="w-full min-w-0">
  {embedded?<div role="note" className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-slate-800">
   <p className="flex items-center gap-2 text-sm font-semibold"><ExternalLink size={16} className="shrink-0 text-blue-700"/> Open in your browser for Google sign-in</p>
   <p className="mt-1.5 text-xs leading-relaxed text-slate-700">Use email below, or open this page in Chrome or Safari for Google sign-in.</p>
   <details className="mt-2"><summary className="cursor-pointer text-xs font-semibold text-blue-800">How to open in Chrome or Safari</summary><p className="mt-1 text-xs text-slate-700">Tap the app menu (⋯) and choose Open in browser, or copy the link below.</p><div className="mt-2 flex items-center gap-2"><input aria-label="Sign-in link" readOnly value={url} onFocus={e=>e.target.select()} className="min-w-0 flex-1 rounded-md border border-blue-200 bg-white p-2 text-base sm:text-xs text-slate-700"/><button type="button" onClick={copy} className="shrink-0 inline-flex min-h-11 items-center gap-1 rounded-md border border-blue-200 bg-white px-2 text-xs font-semibold text-blue-800"><Copy size={13}/>{copied?'Copied':'Copy'}</button></div></details>
  </div>:!configured||scriptFailed?<div role="status" className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700"><AlertCircle size={15} className="shrink-0"/>Google sign-in is currently unavailable. Use email, or try again in Chrome or Safari.</div>:width>=200?<div aria-disabled={disabled} className={'flex justify-center '+(disabled?'pointer-events-none opacity-60':'')}>
   <GoogleOAuthProvider clientId={clientId} onScriptLoadError={fail}>
    <GoogleLogin key={width} width={String(width)} useOneTap={false} text={mode==='signup'?'signup_with':'signin_with'} onSuccess={onSuccess} onError={()=>{reportEvent('google_sdk_error','client_error');onError('Google sign-in could not be completed. Try again in Chrome or Safari, or use your original sign-in method.');}}/>
   </GoogleOAuthProvider>
  </div>:<p className="text-xs text-slate-600">Use the email form below to continue.</p>}
 </div>;
}
