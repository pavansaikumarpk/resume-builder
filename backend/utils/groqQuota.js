const {setTimeout:sleep}=require('node:timers/promises');

// Only model identifiers and expiry times are shared, never request data or errors.
function createQuotaGuard(now=Date.now,wait=sleep){
 const until=new Map();
 function throttled(ms){
  const seconds=Math.ceil(ms/1000);
  return Object.assign(Error('Provider cooldown'),{
   response:{status:429,headers:{'retry-after':String(seconds)}}
  });
 }
 async function request(model,send){
  const remaining=(until.get(model)||0)-now();
  if(remaining>0)throw throttled(remaining);
  try{return await send();}
  catch(error){
   if(error.response?.status!==429)throw error;
   const seconds=Number(error.response.headers?.['retry-after']);
   if(Number.isFinite(seconds)&&seconds>0&&seconds<=86400){
    until.set(model,Math.max(until.get(model)||0,now()+Math.ceil(seconds*1000)));
   }
   throw error;
  }
 }
 async function run(models,state,signal,send){
  try{return await send();}
  catch(error){
   if(error.response?.status!==429||signal.aborted)throw error;
   const delay=Math.min(...models.map(model=>(until.get(model)||0)-now()));
   // Only retry when both models explicitly supplied a cooldown, and
   // reserve time for completion and verification within the existing deadline.
   if(delay<=0)throw error;
   if(state.waited||delay>20000||now()+delay+15000>=state.deadline)throw throttled(delay);
   state.waited=true;
   try{await wait(delay+100,undefined,{signal});}
   catch(e){if(signal.aborted)throw Object.assign(Error('Review timed out'),{code:'ETIMEDOUT'});throw e;}
   return send();
  }
 }
 return {request,run};
}
module.exports={createQuotaGuard};
