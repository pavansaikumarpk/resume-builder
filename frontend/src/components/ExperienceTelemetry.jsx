import {useEffect,useRef} from 'react';
import {useLocation} from 'react-router-dom';
import {routeEvent} from '../utils/telemetryRules.js';
import {getToken} from '../utils/sessionStorage.js';
import {reportEvent,funnel} from '../utils/telemetry.js';

export function ExperienceTelemetry(){
 const location=useLocation();
 const lastRoute=useRef(null),loadReported=useRef(false);
 useEffect(()=>{
  if(!getToken()&&['/','/check','/signup'].includes(location.pathname))funnel('visit');
  const event=routeEvent(location.pathname);
  if(event&&lastRoute.current!==location.key+':'+event){lastRoute.current=location.key+':'+event;reportEvent(event);}
 },[location.key,location.pathname]);
 useEffect(()=>{
  const send=()=>{
   if(loadReported.current)return;
   loadReported.current=true;
   const nav=performance.getEntriesByType('navigation')[0];
   if(nav?.domContentLoadedEventEnd>0)reportEvent('initial_dom_ready','ok',nav.domContentLoadedEventEnd);
   const paint=performance.getEntriesByName('first-contentful-paint')[0];
   if(paint?.startTime>0)reportEvent('first_contentful_paint','ok',paint.startTime);
  };
  if(document.readyState==='complete'){send();return;}
  window.addEventListener('load',send,{once:true});
  return()=>window.removeEventListener('load',send);
 },[]);
 return null;
}
