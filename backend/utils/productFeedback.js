const SOURCES=new Set(['general','dashboard','guest_check','ai_review','ai_error','pdf','signup','login','editor']);
const CATEGORIES=new Set(['ai_quality','speed','authentication','pdf','editor','feature','other']);
const KEYS=['submissionId','source','rating','category','note','device','browser'];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function validateFeedback(raw,now=new Date()){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==KEYS.length+Number(raw.quoteConsent===true)||!KEYS.every(k=>Object.hasOwn(raw,k)))return null;
 const {submissionId,source,rating,category,note,device,browser}=raw;
 if(typeof submissionId!=='string'||!UUID.test(submissionId)||!SOURCES.has(source)||!['mobile','desktop'].includes(device)||!['embedded','browser'].includes(browser))return null;
 if(rating!==null&&(!Number.isInteger(rating)||rating<1||rating>5))return null;
 if(category!==null&&!CATEGORIES.has(category))return null;
 if(typeof note!=='string'||note.length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(note))return null;
 const clean=note.trim();
 if(raw.quoteConsent===true&&!clean)return null;
 if(rating===null&&category===null&&!clean)return null;
 return {quoteConsent:raw.quoteConsent===true,_id:submissionId.toLowerCase(),source,rating,category,note:clean,device,browser,createdAt:now,expireAt:new Date(now.getTime()+180*86400000)};
}
module.exports={validateFeedback};
