const {createHash,randomBytes}=require('node:crypto');
// Process-local, bounded, user-isolated and short-lived; no persisted resume
// data, shared/cross-account cache, or logged cache keys.
function canResume(error){
 const status=error.response?.status||error.status;
 if(status)return status===408||status===429||status>=500;
 return ['ETIMEDOUT','ECONNABORTED','ECONNRESET','EAI_AGAIN','ERR_NETWORK','ERR_CANCELED'].includes(error.code);
}
function createReviewCache({ttlMs=120000,maxEntries=16,maxBytes=128*1024,now=Date.now}={}){
 const salt=randomBytes(32),cache=new Map(),inFlight=new Map();
 const keyFor=(userId,mode,data,jd)=>createHash('sha256').update(salt).update(JSON.stringify([String(userId),mode,data,jd])).digest('hex');
 function prune(){
  for(const [key,value] of cache)if(value.expires<=now())cache.delete(key);
 }
 async function run(userId,mode,data,jd,produce){
  if(!userId)return produce();
  prune();
  const key=keyFor(userId,mode,data,jd),saved=cache.get(key);
  if(saved&&!saved.partial)return JSON.parse(saved.json);
  if(inFlight.has(key))return JSON.parse(await inFlight.get(key));
  if(inFlight.size>=maxEntries)throw Object.assign(Error('Review capacity reached'),{status:503});
  // The same account, mode, full resume and posting must match. A
  // checkpoint is input to the next review, never a response to the client.
  const progress=mode==='recommendations'?(saved?JSON.parse(saved.json):{}):undefined;
  if(saved)cache.delete(key);
  function save(json,partial){
   if(Buffer.byteLength(json)>maxBytes)return;
   prune();while(cache.size>=maxEntries)cache.delete(cache.keys().next().value);
   const entry={json,partial,expires:now()+ttlMs};
   cache.set(key,entry);
   const timer=setTimeout(()=>{if(cache.get(key)===entry)cache.delete(key);},ttlMs);timer.unref?.();
  }
  const work=Promise.resolve().then(()=>produce(progress)).then(result=>{
   const json=JSON.stringify(result);
   if(result?.success===true)save(json,false);
   return json;
  },error=>{
   if(progress&&canResume(error)&&Object.keys(progress).length){
    save(JSON.stringify(progress),true);
   }
   throw error;
  });
  inFlight.set(key,work);
  try{return JSON.parse(await work);}finally{if(inFlight.get(key)===work)inFlight.delete(key);}
 }
 return {run};
}
const reviewCache=createReviewCache();
module.exports={createReviewCache,reviewCache};
