import {recordStep} from './funnel.js';
import {API_BASE_URL} from './apiConfig.js';
import {classifyBrowser} from './browserContext.js';

// Cookie-free coarse counts. The request never carries credentials, resume data,
// raw user agents, full URLs, identifiers or error text. Respect DNT/GPC.
export function reportEvent(event,outcome='ok',elapsedMs=0){
 try{
  if(navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||window.doNotTrack==='1')return;
  const {device,browser}=classifyBrowser(navigator.userAgent,navigator.maxTouchPoints);
  if(browser==='bot')return;
  const body=JSON.stringify({event,outcome,device,browser,elapsedMs:Math.round(Math.max(0,Math.min(180000,Number(elapsedMs)||0)))});
  void fetch(API_BASE_URL+'/telemetry',{method:'POST',body,headers:{'Content-Type':'text/plain'},credentials:'omit',referrerPolicy:'no-referrer',keepalive:true}).catch(()=>{});
 }catch{}
}
export function funnel(step){
 try{
  if(navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||window.doNotTrack==='1'||classifyBrowser(navigator.userAgent,navigator.maxTouchPoints).browser==='bot')return;
  recordStep(step,reportEvent,sessionStorage,window.location.search);
 }catch{}
}
export function downloaded(){reportEvent('pdf_download_click');funnel('download')}
