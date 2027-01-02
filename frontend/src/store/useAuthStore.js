import { discardGuest } from '../utils/guestTransfer';
import {clearDrafts} from '../utils/draftRecovery.js';
import {create} from 'zustand';
import api from '../utils/api';
import {authFailureMessage} from '../utils/browserContext.js';
import {readStoredUser,saveAuth,clearAuth} from '../utils/sessionStorage.js';
import {resetSteps} from '../utils/funnel.js';
import {reportEvent,funnel} from '../utils/telemetry.js';

export const useAuthStore=create((set,get)=>{
 const authenticate=async(action,payload)=>{
  if(get().isLoading)return {success:false,message:'A sign-in request is already in progress.'};
  set({isLoading:true});
  reportEvent(action+'_attempt');
  try{
   const {data}=await api.post('/auth/'+action,payload,{timeout:20000});
   saveAuth(data);
   if(action==='signup'||(action==='google'&&data.newAccount===true))funnel('signup');
   set({user:data});
   reportEvent(action+'_session_ready');
   return {success:true};
  }catch(error){
   if(error?.code==='SESSION_STORAGE')reportEvent('session_storage_error','client_error');
   return {success:false,message:authFailureMessage(error,action)};
  }finally{set({isLoading:false});}
 };
 return {
  user:readStoredUser(),isLoading:false,
  login:(email,password)=>authenticate('login',{email,password}),
  signup:(username,email,password)=>authenticate('signup',{username,email,password}),
  googleAuth:token=>authenticate('google',{token}),
  logout:()=>{discardGuest();resetSteps();clearDrafts();clearAuth();set({user:null});window.location.href='/login';}
 };
});
