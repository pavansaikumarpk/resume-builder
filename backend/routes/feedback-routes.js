const express=require('express');
const {rateLimit}=require('express-rate-limit');
const {validateFeedback}=require('../utils/productFeedback');
const Feedback=require('../models/productFeedbackModel');

function createFeedbackRouter({model=Feedback,limiter=rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:false,legacyHeaders:false,handler:(_req,res)=>res.status(429).json({message:'Too many feedback submissions. Please try again later.'})})}={}){
 const router=express.Router();
 router.post('/',limiter,express.json({limit:'4kb',strict:true}),async(req,res)=>{
  if(/bot\b|crawler|spider|headlesschrome|facebookexternalhit|preview|lighthouse/i.test(req.get('User-Agent')||''))return res.status(400).json({message:'Feedback is intended for website visitors.'});
  const feedback=validateFeedback(req.body);
  if(!feedback)return res.status(400).json({message:'Choose a rating or issue, or enter a short comment.'});
  const {_id,...fields}=feedback;
  try{
   // Request IDs are random per submission, not visitor or account identifiers.
   // A retried request cannot produce duplicate feedback.
   await model.updateOne({_id},{$setOnInsert:fields},{upsert:true,setDefaultsOnInsert:false});
   return res.sendStatus(204);
  }catch(error){
   if(error?.code===11000)return res.sendStatus(204);
   return res.status(503).json({message:'Feedback could not be saved. Your message is still here; please retry.'});
  }
 });
 return router;
}
module.exports=createFeedbackRouter();
module.exports.createFeedbackRouter=createFeedbackRouter;
