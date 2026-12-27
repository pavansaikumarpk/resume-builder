const mongoose=require('mongoose');
const schema=new mongoose.Schema({
 _id:{type:String,required:true},
 source:{type:String,required:true},
 rating:{type:Number,default:null,min:1,max:5},
 category:{type:String,default:null},
 quoteConsent:{type:Boolean,default:false},
 note:{type:String,default:'',maxlength:500},
 device:{type:String,required:true},
 browser:{type:String,required:true},
 createdAt:{type:Date,required:true},
 expireAt:{type:Date,required:true}
},{versionKey:false,collection:'productfeedback'});
schema.index({expireAt:1},{expireAfterSeconds:0});
schema.index({createdAt:-1,source:1});
module.exports=mongoose.model('ProductFeedback',schema);
