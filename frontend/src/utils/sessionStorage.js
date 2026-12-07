export function getToken(){
 try{return localStorage.getItem('token');}catch{return null;}
}
export function clearAuth(){
 try{localStorage.removeItem('userInfo');}catch{}
 try{localStorage.removeItem('token');}catch{}
}
export function readStoredUser(){
 try{const raw=localStorage.getItem('userInfo');return raw?JSON.parse(raw):null;}catch{clearAuth();return null;}
}
export function saveAuth(data){
 if(!data||typeof data.token!=='string'||!data.token.trim())throw Error('Missing session token');
 try{localStorage.setItem('userInfo',JSON.stringify(data));localStorage.setItem('token',data.token);}
 catch{clearAuth();throw Object.assign(Error('Browser storage unavailable'),{code:'SESSION_STORAGE'});}
}
