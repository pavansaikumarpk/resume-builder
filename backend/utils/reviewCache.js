const {createHash,randomBytes}=require('node:crypto');
// Process-local, bounded, user-isolated and short-lived; no persisted resume
// data, shared/cross-account cache, or logged cache keys.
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
  if(saved)return JSON.parse(saved.json);
  if(inFlight.has(key))return JSON.parse(await inFlight.get(key));
  if(inFlight.size>=maxEntries)throw Object.assign(Error('Review capacity reached'),{status:503});
  const work=Promise.resolve().then(produce).then(result=>{
   const json=JSON.stringify(result);
   if(result?.success===true&&Buffer.byteLength(json)<=maxBytes){
    prune();while(cache.size>=maxEntries)cache.delete(cache.keys().next().value);
    const entry={json,expires:now()+ttlMs};
    cache.set(key,entry);
    const timer=setTimeout(()=>{if(cache.get(key)===entry)cache.delete(key);},ttlMs);timer.unref?.();
   }
   return json;
  });
  inFlight.set(key,work);
  try{return JSON.parse(await work);}finally{if(inFlight.get(key)===work)inFlight.delete(key);}
 }
 return {run};
}
const reviewCache=createReviewCache();
module.exports={createReviewCache,reviewCache};
