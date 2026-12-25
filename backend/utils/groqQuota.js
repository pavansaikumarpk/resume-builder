const {setTimeout:sleep}=require('node:timers/promises');

// Classify only recognized quota units. Never echo provider messages, account
// identifiers, request text or keys to users or shared cooldown state.
function quotaUnit(error){
 const message=error.response?.data?.error?.message;
 if(typeof message!=='string')return '';
 const units={TPM:'tokens per minute',TPD:'tokens per day',RPM:'requests per minute',RPD:'requests per day',ITPM:'input tokens per minute',OTPM:'output tokens per minute'};
 const match=message.match(/\b(ITPM|OTPM|TPM|TPD|RPM|RPD)\b/i);
 if(match)return units[match[1].toUpperCase()];
 return Object.values(units).find(unit=>message.toLowerCase().includes(unit))||'';
}
function createQuotaGuard(now=Date.now,wait=sleep){
 const until=new Map(),units=new Map();
 function throttled(ms,model){
  const seconds=Math.ceil(ms/1000);
  return Object.assign(Error('Provider cooldown'),{
   quotaUnit:units.get(model),response:{status:429,headers:{'retry-after':String(seconds)}}
  });
 }
 async function request(model,send){
  const remaining=(until.get(model)||0)-now();
  if(remaining>0)throw throttled(remaining,model);
  try{return await send();}
  catch(error){
   if(error.response?.status!==429)throw error;
   error.quotaUnit=quotaUnit(error);
   const seconds=Number(error.response.headers?.['retry-after']);
   if(Number.isFinite(seconds)&&seconds>0&&seconds<=86400){
    const expiry=now()+Math.ceil(seconds*1000);
    if(expiry>=(until.get(model)||0)){
     until.set(model,expiry);
     units.set(model,error.quotaUnit);
    }
   }
   throw error;
  }
 }
 async function run(models,state,signal,send){
  try{return await send();}
  catch(error){
   if(error.response?.status!==429||signal.aborted)throw error;
   // A structured rejection from one model can accompany a 429
   // from the other. An absent timestamp must not erase Retry-After.
   const cooling=models.filter(model=>until.get(model)>now());
   if(!cooling.length)throw error;
   const first=cooling.reduce((a,b)=>(until.get(a)||0)<=(until.get(b)||0)?a:b);
   const delay=(until.get(first)||0)-now();
   // Reserve time for completion and verification within the deadline.
   if(delay<=0)throw error;
   if(state.waited||now()+delay+15100>=state.deadline)throw throttled(delay,first);
   state.waited=true;
   try{await wait(delay+100,undefined,{signal});}
   catch(e){if(signal.aborted)throw Object.assign(Error('Review timed out'),{code:'ETIMEDOUT'});throw e;}
   return send();
  }
 }
 return {request,run};
}
module.exports={createQuotaGuard};
