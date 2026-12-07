import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyBrowser,isSmallViewport,authFailureMessage} from '../src/utils/browserContext.js';
import {apiEvent,httpOutcome,routeEvent} from '../src/utils/telemetryRules.js';
test('X Android and iOS app browsers are recognized',()=>{
 for(const ua of ['Mozilla/5.0 (Linux; Android 13; CPH2127) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 TwitterAndroid','Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Twitter for iPhone','Mozilla/5.0 (Linux; Android 13; Pixel 6; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36','Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram']){
  assert.deepEqual(classifyBrowser(ua),{device:'mobile',browser:'embedded',inApp:true});
 }
});
test('ordinary Chrome and Safari are not blocked; bots excluded',()=>{
 assert.equal(classifyBrowser('Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36').browser,'browser');
 assert.equal(classifyBrowser('Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1').inApp,false);
 assert.equal(classifyBrowser('Googlebot-Mobile').browser,'bot');
 assert.equal(classifyBrowser('Mozilla/5.0 (Macintosh) Safari/605.1.15',5).device,'mobile');
 assert.equal(isSmallViewport(390),true);assert.equal(isSmallViewport(1440),false);
});
test('auth errors describe connection, timeout and rate limit separately',()=>{
 assert.match(authFailureMessage({response:{status:429}},'signup'),/Too many/);
 assert.match(authFailureMessage({code:'ECONNABORTED'},'login'),/too long/);
 assert.match(authFailureMessage({code:'SESSION_STORAGE'},'google'),/storage/);
 assert.match(authFailureMessage({response:{status:401}},'google'),/Chrome or Safari/);
});
test('telemetry whitelists names and never emits URL or identifiers',()=>{
 assert.equal(apiEvent('POST','/auth/signup'),'signup_http');
 assert.equal(apiEvent('PUT','/resume/01234567890123456789abcd'),'resume_save_http');
 assert.equal(apiEvent('GET','/resume/public/private-name'),null);
 assert.equal(apiEvent('GET','/usage/ai'),null);
 assert.equal(routeEvent('/workspace/private-id'),'workspace_view');
 assert.equal(routeEvent('/p/private-name'),null);
 assert.equal(httpOutcome(429),'rate_limited');assert.equal(httpOutcome(502),'server_error');
 assert.equal(httpOutcome(undefined,'ETIMEDOUT'),'timeout');
 assert.equal(httpOutcome(undefined),'network_error');
});
