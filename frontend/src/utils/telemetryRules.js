// Fixed names only: never transmit an ID, path, full URL or private content.
export function apiEvent(method,url){
 const verb=String(method||'get').toLowerCase();
 const path=String(url||'').split('?')[0];
 if(verb==='post'){
  const event={'/auth/signup':'signup_http','/auth/login':'login_http','/auth/google':'google_http','/ai/quick-resume':'quick_resume_http','/import/text':'import_http','/ai/tailor-resume':'tailor_http','/ai/optimize-bullet':'bullet_http','/ai/organize-skills':'skills_http','/import':'import_http','/resume':'resume_create_http'}[path];
  if(event)return event;
 }
 if(verb==='get'&&path==='/resume')return 'resume_list_http';
 if(verb==='get'&&/^\/resume\/[a-f0-9]{24}$/i.test(path))return 'resume_open_http';
 if(verb==='put'&&/^\/resume\/[a-f0-9]{24}$/i.test(path))return 'resume_save_http';
 return null;
}
export function httpOutcome(status,code){
 if(code==='ERR_CANCELED')return 'cancelled';
 if(code==='ECONNABORTED'||code==='ETIMEDOUT')return 'timeout';
 if(status===429)return 'rate_limited';
 if(status>=500)return 'server_error';
 if(status>=400)return 'client_error';
 if(status>=200&&status<300)return 'ok';
 return 'network_error';
}
export function routeEvent(path){
 if(path==='/')return 'home_view';
 if(path==='/check')return 'guest_check_view';
 if(path==='/feedback')return 'feedback_view';
 if(path==='/signup')return 'signup_view';
 if(path==='/login')return 'login_view';
 if(path==='/dashboard')return 'dashboard_view';
 if(/^\/workspace\/[^/]+$/.test(path))return 'workspace_view';
 return null;
}
