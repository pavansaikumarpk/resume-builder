const EVENTS=new Set(['feedback_view','feedback_submitted','feedback_prompt_dismissed','bullet_http','skills_http','guest_check_view','guest_check_complete','home_view','signup_view','login_view','dashboard_view','workspace_view','initial_dom_ready','first_contentful_paint','signup_http','login_http','google_http','tailor_http','quick_resume_http','import_http','resume_create_http','resume_open_http','resume_save_http','google_embedded_notice','google_sdk_error','session_storage_error','pdf_generate','pdf_download_click','tailor_validation_error','signup_attempt','login_attempt','google_attempt','signup_session_ready','login_session_ready','google_session_ready','resume_list_http','recommendation_applied','recommendation_skipped']);
for(const source of ['college','placement','linkedin','instagram','x','reddit','guide','direct']){
 for(const stage of ['visit','signup','download'])EVENTS.add('funnel_'+source+'_'+stage);
}
for(const event of ['demo_role','demo_compare','checklist_download'])EVENTS.add(event);
const OUTCOMES=new Set(['ok','client_error','server_error','rate_limited','network_error','timeout','cancelled']);
function durationBucket(ms){
 if(ms===0)return 'none';
 if(ms<250)return 'lt250ms';
 if(ms<1000)return '250ms-1s';
 if(ms<3000)return '1-3s';
 if(ms<10000)return '3-10s';
 if(ms<30000)return '10-30s';
 if(ms<60000)return '30-60s';
 return '60s-plus';
}
function validateMetric(raw,now=new Date()){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==5)return null;
 const {event,outcome,device,browser,elapsedMs}=raw;
 if(!EVENTS.has(event)||!OUTCOMES.has(outcome)||!['mobile','desktop'].includes(device)||!['embedded','browser'].includes(browser)||!Number.isInteger(elapsedMs)||elapsedMs<0||elapsedMs>180000)return null;
 const date=new Date(now.getTime()+330*60000).toISOString().slice(0,10);
 const bucket=durationBucket(elapsedMs);
 const id=[date,event,outcome,device,browser,bucket].join('|');
 return {id,date,event,outcome,device,browser,bucket,expireAt:new Date(now.getTime()+90*86400000)};
}
module.exports={validateMetric,durationBucket};
