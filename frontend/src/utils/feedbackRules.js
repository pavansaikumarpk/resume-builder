export const FEEDBACK_CATEGORIES=[['ai_quality','AI suggestions'],['speed','Speed or loading'],['authentication','Login or signup'],['pdf','PDF import or export'],['editor','Editing or mobile layout'],['feature','Feature request'],['other','Something else']];
export const FEEDBACK_SOURCES=['general','dashboard','guest_check','ai_review','ai_error','pdf','signup','login','editor'];
export const SNOOZE_KEY='hr_feedback_snooze_until';
export const SNOOZE_MS=7*24*60*60*1000;
let memorySnooze=0;
export function feedbackSnoozed(storage,now=Date.now()){
 try{return Math.max(memorySnooze,Number(storage?.getItem(SNOOZE_KEY))||0)>now;}catch{return memorySnooze>now;}
}
export function snoozeFeedback(storage,now=Date.now()){
 memorySnooze=now+SNOOZE_MS;
 try{storage?.setItem(SNOOZE_KEY,String(memorySnooze));}catch{}
 return memorySnooze;
}
export function browserStorage(){try{return window.localStorage;}catch{return null;}}
export function canSubmitFeedback({rating,category,note}){
 return (Number.isInteger(rating)&&rating>=1&&rating<=5)||FEEDBACK_CATEGORIES.some(([id])=>id===category)||!!note?.trim();
}
export function submissionPayload(source,form,id,context){
 return {...(form.quoteConsent===true&&form.note.trim()?{quoteConsent:true}:{}),submissionId:id,source:FEEDBACK_SOURCES.includes(source)?source:'general',rating:form.rating,category:form.category,note:form.note.trim().slice(0,500),device:context.device,browser:context.browser};
}
