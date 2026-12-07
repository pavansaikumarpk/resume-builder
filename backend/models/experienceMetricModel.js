const mongoose=require('mongoose');
const schema=new mongoose.Schema({
 _id:{type:String,required:true},
 date:{type:String,required:true},
 event:{type:String,required:true},
 outcome:{type:String,required:true},
 device:{type:String,required:true},
 browser:{type:String,required:true},
 bucket:{type:String,required:true},
 count:{type:Number,required:true},
 expireAt:{type:Date,required:true}
},{versionKey:false,collection:'experiencemetrics'});
schema.index({expireAt:1},{expireAfterSeconds:0});
module.exports=mongoose.model('ExperienceMetric',schema);
