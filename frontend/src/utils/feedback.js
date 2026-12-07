import {API_BASE_URL} from './apiConfig.js';
import {classifyBrowser} from './browserContext.js';
export * from './feedbackRules.js';
export async function sendFeedback(payload){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{
  const response=await fetch(API_BASE_URL+'/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
  if(!response.ok)throw Error(response.status===429?'Too many submissions. Please try later.':'Could not send feedback. Your message is still here.');
 }catch(error){if(error?.name==='AbortError')throw Error('Feedback took too long. Please retry.');throw error;}
 finally{clearTimeout(timer);}
}
export function feedbackContext(){
 const c=classifyBrowser(navigator.userAgent,navigator.maxTouchPoints);
 return {device:c.device,browser:c.browser};
}
