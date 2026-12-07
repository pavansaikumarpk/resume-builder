const express=require('express');
const {rateLimit}=require('express-rate-limit');
const {validateMetric}=require('../utils/experienceMetrics');
const Metric=require('../models/experienceMetricModel');

const router=express.Router();
const limiter=rateLimit({windowMs:5*60*1000,limit:90,standardHeaders:false,legacyHeaders:false,handler:(_req,res)=>res.sendStatus(429)});
router.post('/',limiter,express.text({type:'text/plain',limit:'1kb'}),async(req,res)=>{
 if(req.get('DNT')==='1'||req.get('Sec-GPC')==='1')return res.sendStatus(204);
 let raw;
 try{raw=JSON.parse(req.body);}catch{return res.sendStatus(400);}
 const metric=validateMetric(raw);
 if(!metric)return res.sendStatus(400);
 const {id,...fields}=metric;
 try{
  await Metric.updateOne({_id:id},{$setOnInsert:fields,$inc:{count:1}},{upsert:true,setDefaultsOnInsert:false});
  return res.sendStatus(204);
 }catch{return res.sendStatus(503);}
});
module.exports=router;
