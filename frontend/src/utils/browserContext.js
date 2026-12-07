// Only coarse classes, never the raw user agent or an identity.
export function classifyBrowser(ua='',touchPoints=0){
 const s=String(ua);
 const mobile=/Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(s)||(/Macintosh/i.test(s)&&touchPoints>1);
 const bot=/bot\b|crawler|spider|headlesschrome|facebookexternalhit|facebookcatalog|preview|curl\/|wget\/|python-requests|lighthouse|slurp/i.test(s);
 const inApp=/Twitter(?:\/|For|Android|iPhone|\b)|\bX\/[0-9]|FBAN|FBAV|Instagram|Messenger|Line\/|TikTok|BytedanceWebview|Snapchat|LinkedInApp|;\s*wv\)|\bWebView\b/i.test(s)||(/iPhone|iPad|iPod/i.test(s)&&/AppleWebKit/i.test(s)&&!/Safari|CriOS|FxiOS|EdgiOS/i.test(s));
 return {device:mobile?'mobile':'desktop',browser:bot?'bot':inApp?'embedded':'browser',inApp:!bot&&inApp};
}
export function isSmallViewport(width){return Number(width)<1024;}
export function authFailureMessage(error,action){
 const status=error?.response?.status;
 const raw=error?.response?.data?.message;
 if(error?.code==='SESSION_STORAGE')return 'Your browser blocked account storage. Open this site in Chrome or Safari and sign in again.';
 if(status===429)return 'Too many sign-in attempts. Please wait a few minutes and try again.';
 if(error?.code==='ECONNABORTED'||error?.code==='ETIMEDOUT')return 'The server took too long to respond. Check your connection and try again.';
 if(!error?.response)return 'Could not connect. Check your internet connection and try again.';
 if(status>=500)return 'Our sign-in service is temporarily unavailable. Please try again shortly.';
 if(action==='google'&&status===401)return 'Google sign-in could not be verified. Try again in Chrome or Safari, or use your original sign-in method.';
 if(typeof raw==='string'&&raw.length<=240&&raw.trim())return raw;
 return action==='signup'?'Could not create an account. Check your details and try again.':'Could not sign in. Check your details and try again.';
}
