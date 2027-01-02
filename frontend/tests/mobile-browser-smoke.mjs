// Uses only mocked application APIs and fictional data. No production accounts,
// provider calls, or MongoDB writes. Tests real compiled UI and actual PDF bytes.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync,statSync,readdirSync} from 'node:fs';
// The production host uses text/plain for .mjs, unlike Vite preview.
const assets=readdirSync('dist/assets');
assert.ok(assets.some(name=>/^pdf\.worker-[\w-]+\.js$/.test(name)), 'PDF worker needs a .js URL');
assert.ok(!assets.some(name=>/^pdf\.worker.*\.mjs$/.test(name)), 'Unsupported PDF worker MIME type');
const workspace=assets.find(name=>/^WorkspacePage-[\w-]+\.js$/.test(name));
assert.ok(workspace && statSync('dist/assets/'+workspace).size<210000,'Workspace JS exceeds 210 KB');
const previewBytes=['classic','jake','academic'].reduce((sum,name)=>sum+statSync('dist/'+name+'-preview.webp').size,0);
assert.ok(previewBytes<200000,'Template previews exceed 200 KB');
const builtHtml=readFileSync('dist/index.html','utf8');
const entry=builtHtml.match(/<script\b[^>]*src="(\/assets\/[^" ]+\.js)"/);
assert.ok(entry,'Compiled entry script missing');
const entryBytes=statSync('dist'+entry[1]).size;
assert.ok(entryBytes<250000,'Initial JavaScript entry exceeds 250 KB');
console.log('Initial JS entry: '+entryBytes+' bytes (<250 KB budget)');
import {chromium,webkit} from 'playwright';
const origin='http://127.0.0.1:4173';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'inherit'});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const id='01234567890123456789abcd';
const user={_id:'01234567890123456789abce',username:'Sample Student',email:'sample@example.invalid',token:'fictional-local-test-token'};
const resume={_id:id,title:'Sample resume',templateName:'jakes-resume',isPublic:false,updatedAt:'2026-12-07T12:00:00Z',resumeData:{summary:'Developer',personalInfo:{firstName:'Sample',lastName:'Student',email:'sample@example.invalid'},experience:[{company:'Sample employer',description:['Built APIs']}],sections:[{key:'summary',title:'Professional Summary',isCustom:false},{key:'experience',title:'Experience',isCustom:false}]}};
const review={success:true,reviewVersion:3,reviewedPointCount:2,changedPointCount:3,skillSuggestionCount:1,jobContextStatus:'analyzed',jobContext:{company:'',role:'Backend developer internship',domain:'Backend development',domainQuote:'developing REST APIs',seniority:'Internship',seniorityQuote:'internship',priorities:[{name:'API development',kind:'requirement',jdQuote:'developing REST APIs',evidenceIds:['P2'],gap:'Confirm REST API experience.'},{name:'Java development',kind:'requirement',jdQuote:'Java applications',evidenceIds:[],gap:'Java not listed.'}]},items:[{id:'P1',kind:'text',sectionKey:'summary',sectionTitle:'Professional Summary',source:'Developer',original:'Developer',action:'modify',options:[{text:'Software developer',reason:'Clarifies role'},{text:'Backend developer',reason:'Focuses role'}],reason:'Clarifies role',priority:'high',qualityStatus:'verified'},{id:'P2',kind:'bullet',sectionKey:'experience',sectionTitle:'Experience',itemIndex:0,bulletIndex:0,original:'Built APIs',source:'Built APIs',action:'modify',options:[{text:'Built APIs serving [actual number of users] users',reason:'How many users were served?',requiresConfirmation:true}],reason:'Potential measurable impact',priority:'medium',qualityStatus:'needs_confirmation'},{id:'SUG1',kind:'skillAdd',sectionKey:'skills',sectionTitle:'JD skill suggestions',category:'Programming',source:'',original:'',action:'add',options:[{text:'Java',requiresConfirmation:true,reason:'Add if you have practical knowledge'}],reason:'Requested by the job, but not established in the supplied resume.',jdQuote:'Java applications',priority:'high',qualityStatus:'needs_confirmation',evidenceStatus:'not_evidenced',matchType:'explicit'}]};
const checkWidth=async page=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'document overflows viewport');
async function mobileJourney(engine,ua,width){
 const browser=await engine.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width,height:720},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:ua,acceptDownloads:true});
  const events=[],errors=[],calls={signup:0,create:0,save:0};
  let failSave=false;const feedback=[];
  let current=structuredClone(resume);
  await context.route('**/api/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname,method=req.method();
   const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
   if(path==='/api/feedback'){feedback.push(req.postDataJSON());return route.fulfill({status:204});}
   if(path==='/api/telemetry'){
    const data=JSON.parse(req.postData());
    assert.deepEqual(Object.keys(data).sort(),['browser','device','elapsedMs','event','outcome']);
    events.push(data);return route.fulfill({status:204});
   }
   if(path==='/api/auth/signup'){
    if(++calls.signup===1)return json({message:'Rate limited'},429);
    return json(user,201);
   }
   if(path==='/api/resume'&&method==='GET')return json(calls.create?[current]:[]);
   if(path==='/api/resume'&&method==='POST'){calls.create++;return json(current,201);}
   if(path==='/api/resume/'+id&&method==='GET')return json(current);
   if(path==='/api/resume/'+id&&method==='PUT'){
    calls.save++;if(failSave)return json({message:'Temporary save error'},503);current={...current,...req.postDataJSON()};return json(current);
   }
   if(path==='/api/ai/tailor-resume')return json(review);
   if(path==='/api/usage/ai')return json({today:{},history:[]});
   return json({message:'Unexpected mock endpoint'},404);
  });
  // No third-party requests during the test.
  await context.route('https://**/*',r=>r.abort());
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/signup?utm_source=college');
  await page.getByText('Open in your browser for Google sign-in',{exact:true}).waitFor();
  await checkWidth(page);
  assert.equal(await page.locator('iframe[src*="accounts.google"]').count(),0);
  await page.getByPlaceholder('Enter your full name').fill('Sample Student');
  await page.getByPlaceholder('Enter your email address').fill('sample@example.invalid');
  await page.getByPlaceholder('Enter your password').fill('sample-password');
  const createAccount=page.getByRole('button',{name:'Create account',exact:true});
  // Dismiss the soft keyboard as a phone user would before tapping submit.
  await page.getByPlaceholder('Enter your password').press('Tab');
  await createAccount.scrollIntoViewIfNeeded();
  await createAccount.tap();
  await page.getByRole('alert').filter({hasText:'Too many sign-in attempts'}).waitFor();
  await createAccount.scrollIntoViewIfNeeded();
  await createAccount.tap();
  await page.waitForURL('**/dashboard');
  await page.getByText('No resumes yet',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Give feedback',exact:true}).click();
  await page.getByRole('button',{name:'4 out of 5',exact:true}).click();
  await page.getByRole('button',{name:'Send feedback',exact:true}).click();
  await page.getByText('Thanks for helping us improve HaveResume.').waitFor();
  assert.equal(feedback.length,1);assert.equal(feedback[0].source,'dashboard');assert.equal(feedback[0].rating,4);
  assert.deepEqual(Object.keys(feedback[0]).sort(),['browser','category','device','note','rating','source','submissionId']);
  await checkWidth(page);
  await page.getByRole('button',{name:'New resume',exact:true}).click();
  await page.waitForURL('**/workspace/'+id);
  await page.getByRole('navigation',{name:'Workspace views'}).waitFor();
  await checkWidth(page);
  await page.getByRole('button',{name:'AI Tailor',exact:true}).click();
  await page.getByLabel('Target job description').fill('Backend developer internship requiring experience developing REST APIs and Java applications.');
  await page.getByLabel('Target job description').press('Tab');
  await page.getByRole('button',{name:'Tailor for this job',exact:true}).tap();
  await page.getByRole('heading',{name:'Target job analysis',exact:true}).waitFor();
  await page.getByText('Backend developer internship',{exact:true}).waitFor();
  await page.getByText('What this employer is looking for',{exact:true}).click();
  await page.getByText('Check: Java not listed.',{exact:true}).waitFor();
  await page.getByText('What this employer is looking for',{exact:true}).click();
  await page.getByText('1 job-specific skill suggestions',{exact:true}).waitFor();
  await page.getByRole('button',{name:'JD skills 1',exact:true}).click();
  const skillCard=page.locator('article').filter({hasText:'Requested by the job'});
  const addSkill=skillCard.getByRole('button',{name:'Add skill',exact:true});
  await addSkill.waitFor();assert.equal(await addSkill.isEnabled(),false);
  await skillCard.getByRole('checkbox',{name:'I have this skill and can demonstrate it.'}).check();
  assert.equal(await addSkill.isEnabled(),true);
  await addSkill.click();
  await page.getByRole('button',{name:'Pending 2',exact:true}).click();
  const summaryCard=page.locator('article').filter({hasText:'Clarifies role'});
  await summaryCard.getByRole('button',{name:'Replace with option 1',exact:true}).waitFor();
  await summaryCard.getByRole('radio').nth(1).check();
  await summaryCard.getByRole('button',{name:'Replace with option 2',exact:true}).click();
  const impactCard=page.locator('article').filter({hasText:'Potential measurable impact'});
  const applyIdea=impactCard.getByRole('button',{name:'Replace with option 1',exact:true});
  await applyIdea.waitFor();assert.equal(await applyIdea.isEnabled(),false);
  await impactCard.getByRole('textbox',{name:'Option 1 wording'}).fill('Built APIs serving 40 users');
  assert.equal(await applyIdea.isEnabled(),false);
  await impactCard.getByRole('checkbox',{name:'I confirm that this wording accurately describes my experience.'}).check();
  assert.equal(await applyIdea.isEnabled(),true);
  await applyIdea.click();
  assert.equal(await page.getByRole('button',{name:'Rate this',exact:true}).count(),0,'contextual feedback should respect seven-day snooze');
  await page.getByRole('button',{name:'Preview & PDF',exact:true}).click();
  await checkWidth(page);
  const save=page.getByRole('link',{name:'Download PDF',exact:true});
  await save.waitFor({timeout:60000});
  const bytes=await save.evaluate(async link=>{
   const data=new Uint8Array(await (await fetch(link.href)).arrayBuffer());
   return {magic:String.fromCharCode(...data.slice(0,4)),size:data.length};
  });
  await save.evaluate(el=>el.addEventListener('click',e=>e.preventDefault(),{once:true}));
  await save.click();
  for(let i=0;i<30&&!events.some(e=>e.event==='funnel_college_download');i++)await delay(100);
  for(const stage of ['visit','signup','download'])assert.equal(events.filter(e=>e.event==='funnel_college_'+stage).length,1,stage);
  assert.equal(bytes.magic,'%PDF');assert.ok(bytes.size>500);
  await page.locator('canvas[data-ready=true]').first().waitFor({timeout:20000});
  await page.getByRole('button',{name:'Edit',exact:true}).click();
  await page.getByRole('button',{name:'Preview & PDF',exact:true}).click();
  await save.waitFor();
  // Autosave is debounced. Assert the applied option reached the mock database.
  for(let i=0;i<40&&(current.resumeData.summary!=='Backend developer'||current.resumeData.experience?.[0]?.description?.[0]!=='Built APIs serving 40 users');i++)await delay(100);
  assert.equal(current.resumeData.summary,'Backend developer');
  assert.ok(current.resumeData.sections.some(s=>s.key==='skills'));
  assert.equal(current.resumeData.skills[0].items[0].name,'Java');
  assert.equal(current.resumeData.experience[0].description[0],'Built APIs serving 40 users');
  assert.equal(calls.create,1);assert.equal(calls.signup,2);assert.ok(calls.save>=1);
  for(let i=0;i<20&&!events.some(e=>e.event==='pdf_generate'&&e.outcome==='ok');i++)await delay(100);
  assert.ok(events.some(e=>e.event==='signup_http'&&e.outcome==='rate_limited'&&e.browser==='embedded'));
  assert.ok(events.some(e=>e.event==='signup_session_ready'&&e.device==='mobile'));
  assert.ok(events.some(e=>e.event==='recommendation_applied'));
  assert.ok(events.some(e=>e.event==='pdf_generate'&&e.outcome==='ok'));
  // Save failure, leave/reopen the same resume, and explicitly retry.
  failSave=true;
  await page.getByRole('button',{name:'AI Tailor',exact:true}).click();
  await page.getByRole('button',{name:'Undo last',exact:true}).click();
  await page.getByRole('button',{name:'Retry save',exact:true}).waitFor();
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Back to dashboard',exact:true}).click();
  await page.waitForURL('**/dashboard');
  await page.getByRole('button',{name:'Open',exact:true}).click();
  await page.waitForURL('**/workspace/'+id);
  await page.getByRole('button',{name:'Retry save',exact:true}).waitFor();
  failSave=false;
  await page.getByRole('button',{name:'Retry save',exact:true}).click();
  await page.getByRole('button',{name:'Retry save',exact:true}).waitFor({state:'hidden'});
  for(let i=0;i<40&&current.resumeData.experience?.[0]?.description?.[0]!=='Built APIs';i++)await delay(100);
  assert.equal(current.resumeData.experience[0].description[0],'Built APIs');
  assert.deepEqual(errors,[]);
  console.log(engine.name()+' mobile '+width+'px: signup recovery, verified review, confirmed impact idea, autosave, PDF bytes, telemetry PASS');
 }finally{await browser.close();}
}

async function guestJourney(){
 const browser=await chromium.launch({headless:true});
 try{
  const staticContext=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
  const staticPage=await staticContext.newPage();await staticPage.goto(origin);
  await staticPage.getByRole('heading',{name:'One resume. Tailored to the job.'}).waitFor();
  await staticPage.getByRole('link',{name:'Check my resume'}).waitFor();
  await staticContext.close();
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36'});
  const requests=[];let feedbackAttempt=0;
  await context.route('**/api/**',r=>{
   const path=new URL(r.request().url()).pathname;requests.push({path,body:r.request().postData()});
   if(path==='/api/feedback'&&++feedbackAttempt===1)return r.fulfill({status:503});
   return r.fulfill({status:204});
  });
  await context.route('https://**/*',r=>r.abort());
  const page=await context.newPage();await page.goto(origin);
  await page.locator('#compare').waitFor();
  await page.getByRole('button',{name:'Before',exact:true}).click();
  await page.getByText(/Worked on a library application/).waitFor();
  await page.getByLabel('Example job').selectOption('1');
  await page.getByRole('button',{name:'After',exact:true}).click();
  await page.getByText('Identified duplicate placement records').waitFor();
  await page.getByRole('button',{name:'Try the sample'}).click();
  await page.getByText('Live sample preview').waitFor();
  await checkWidth(page);
  await page.getByRole('link',{name:'Check my resume',exact:true}).click();
  await page.waitForURL('**/check');
  await page.getByRole('heading',{name:'Check your resume for a job'}).waitFor();
  await page.getByRole('textbox',{name:'Your resume'}).fill('Private fictional sample: Developed Python APIs and PostgreSQL services.');
  await page.getByRole('textbox',{name:'Job description'}).fill('Backend developer using Python, PostgreSQL and Docker.');
  await page.getByRole('button',{name:'Check matching terms'}).click();
  await page.getByText('2 of 3 detected job terms appear in the resume',{exact:true}).waitFor();
  await checkWidth(page);
  for(let i=0;i<20&&!requests.some(r=>r.body?.includes('guest_check_complete'));i++)await delay(100);
  assert.ok(requests.every(r=>r.path==='/api/telemetry'&&!/Private fictional sample|PostgreSQL|Backend developer/.test(r.body||'')),'Guest resume text left browser');
  assert.ok(requests.some(r=>r.body?.includes('guest_check_complete')));
  await page.getByRole('button',{name:'Not now',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Rate this',exact:true}).count(),0);
  await page.getByRole('button',{name:'Check matching terms'}).click();
  assert.equal(await page.getByRole('button',{name:'Rate this',exact:true}).count(),0);
  const [checklist]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download my checklist'}).click()]);
  assert.match(readFileSync(await checklist.path(),'utf8'),/Docker/);
  await page.getByRole('button',{name:'Clear text'}).click();
  const doc=await context.newPage();
  await doc.setContent('<p>Private fictional sample. Built Java services with PostgreSQL.</p>');
  const buffer=await doc.pdf();
  await doc.close();
  await page.locator('input[type="file"]').setInputFiles({name:'private-sample.pdf',mimeType:'application/pdf',buffer});
  await page.waitForFunction(()=>document.querySelector('textarea')?.value.includes('PostgreSQL'));
  assert.ok(requests.every(r=>r.path==='/api/telemetry'&&!/Private fictional|PostgreSQL|private-sample|%PDF/.test(r.body||'')));
  await page.getByRole('button',{name:'Clear text'}).click();
  await page.getByRole('button',{name:'Try sample text'}).click();
  await page.getByRole('button',{name:'Check matching terms'}).click();
  await page.getByText(/Maintain deployment pipelines/).last().waitFor();
  const keep=page.getByRole('checkbox',{name:/Keep my resume text/});
  assert.equal(await keep.isChecked(),false);
  await keep.check();
  const jd=await page.getByRole('textbox',{name:'Job description'}).inputValue();
  const text=await page.getByRole('textbox',{name:'Your resume'}).inputValue();
  let imports=0,saves=0;
  await context.route('**/api/**',route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    const json=data=>route.fulfill({json:data});
    if(path==='/api/auth/signup')return json(user);
    if(path==='/api/import/text'){
      imports++;
      assert.deepEqual(req.postDataJSON(),{text});
      return json({resumeData:resume.resumeData});
    }
    if(path==='/api/resume'&&req.method()==='POST'){
      saves++;
      assert.equal(req.postDataJSON().resumeData.summary,'Developer');
      return json(resume);
    }
    if(path==='/api/resume')return json([]);
    if(path==='/api/resume/'+id)return json(resume);
    return route.fallback();
  });
  await page.getByRole('link',{name:'Tailor my resume'}).click();
  await page.getByPlaceholder('Enter your full name').fill('Sample Student');
  await page.getByPlaceholder('Enter your email address').fill('sample@example.invalid');
  await page.getByPlaceholder('Enter your password').fill('sample-password');
  await page.getByRole('button',{name:'Create account',exact:true}).click();
  const confirm=page.getByRole('button',{name:'Import and save as new'});
  await confirm.waitFor();
  assert.equal(imports+saves,0);
  await confirm.click();
  await page.waitForURL('**/workspace/'+id);
  await page.waitForFunction(value=>[...document.querySelectorAll('textarea')].some(t=>t.value===value),jd);
  assert.equal(imports,1);assert.equal(saves,1);
  await checkWidth(page);
  await page.goto(origin+'/campus.html');
  await page.getByRole('heading',{name:'LinkedIn'}).waitFor();
  await checkWidth(page);
  await page.goto(origin+'/#support');
  await page.waitForFunction(()=>{const box=document.getElementById('support')?.getBoundingClientRect();return box&&box.top>=0&&box.top<innerHeight/2});
  await page.getByLabel('How can I help?').fill('Test request');
  await page.getByRole('button',{name:'Send message'}).click();
  await page.getByText(/message is in the support inbox/).waitFor();
  assert.equal(requests.filter(r=>r.path==='/api/support').length,1);
  assert.equal(requests.filter(r=>r.body?.includes('Test request')).length,1);
  await page.goto(origin+'/feedback?source=guest_check');
  await page.getByRole('heading',{name:'Help us make HaveResume better'}).waitFor();
  await page.getByRole('button',{name:'3 out of 5',exact:true}).click();
  await page.getByLabel('What could be better? (optional)').selectOption('speed');
  await page.getByRole('button',{name:'Add a comment (optional)',exact:true}).click();
  await page.getByRole('textbox',{name:'Your feedback'}).fill('Could load faster');
  const consent=page.getByLabel(/publish my comment/);
  assert.equal(await consent.isChecked(),false);
  await consent.check();
  const submit=page.getByRole('button',{name:'Send feedback',exact:true});
  await submit.click();
  await page.getByRole('alert').filter({hasText:'Could not send feedback'}).waitFor();
  assert.equal(await page.getByRole('textbox',{name:'Your feedback'}).inputValue(),'Could load faster');
  await submit.click();
  await page.getByText('Thanks for helping us improve HaveResume.').waitFor();
  const submissions=requests.filter(r=>r.path==='/api/feedback').map(r=>JSON.parse(r.body));
  assert.equal(submissions.length,2);assert.deepEqual(submissions[0],submissions[1]);
  assert.equal(submissions[0].quoteConsent,true);assert.equal(submissions[0].rating,3);assert.equal(submissions[0].category,'speed');
  assert.ok(!JSON.stringify(submissions).includes('Private fictional sample'));
  await checkWidth(page);
  console.log('Static first render + guest check + feedback snooze/retry/idempotency PASS');
 }finally{await browser.close();}
}

async function quickJourney(engine,width,firstTime=false){
 const browser=await engine.launch({headless:true});
 try {
  const context=await browser.newContext({viewport:{width,height:740},acceptDownloads:true,hasTouch:true,isMobile:true});
  await context.addInitScript(user=>{localStorage.setItem('token',user.token);localStorage.setItem('userInfo',JSON.stringify(user));},user);
  await context.addInitScript(()=>{
    Object.defineProperty(navigator,'canShare',{value:({files})=>files?.[0]?.type==='application/pdf'});
    Object.defineProperty(navigator,'share',{value:async({files})=>{window.sharedPdf=[files[0].name,files[0].size]}});
    Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>{throw Error('denied')}}});
  });
  const copyId='01234567890123456789abcf';
  let saved,requests=0,created=false,imported=false;
  const empty={...resume,resumeData:{}};
  const pdf=firstTime?await (async()=>{
   const p=await context.newPage();
   await p.setContent('<h1>Sample Student</h1><p>Built APIs</p>');
   const buffer=await p.pdf();await p.close();return buffer;
  })():null;
  await context.route('**/api/**',r=>{
   const req=r.request(),path=new URL(req.url()).pathname;
   if(path==='/api/resume'&&req.method()==='GET')return r.fulfill({json:firstTime?[]:[resume]});
   if(firstTime&&path==='/api/resume'&&req.method()==='POST'&&!created){created=true;return r.fulfill({status:201,json:empty})}
   if(firstTime&&path==='/api/resume/'+id&&req.method()==='GET')return r.fulfill({json:empty});
   if(firstTime&&path==='/api/import'){
    imported=req.postDataBuffer().includes(Buffer.from('%PDF-'));
    return r.fulfill({json:{resumeData:resume.resumeData}});
   }
   if(path.endsWith('/telemetry'))return r.fulfill({status:204});
   if(path.endsWith('/ai/quick-resume')){
    if(++requests===1)return r.fulfill({status:429,json:{}});
    return r.fulfill({json:{success:true,role:'Backend Engineer',company:'Acme',summary:'API developer',edits:[{id:'p0',text:'Delivered APIs'}],additions:[{kind:'skill',text:'Java',quote:'Java and SQL required.'},{kind:'qualification',text:'Client onboarding',quote:'Manage client onboarding.'}]}});
   }
   if(path==='/api/resume'&&req.method()==='POST'){
    saved={...req.postDataJSON(),_id:copyId};
    return r.fulfill({status:201,json:saved});
   }
   return r.fulfill({json:path.endsWith(copyId)?saved:resume});
  });
  await context.route('https://**/*',r=>r.abort());
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>console.error(e));
  await page.goto(origin+'/dashboard');
  await page.getByRole('button',{name:firstTime?'Quick Resume from PDF':'Quick Resume',exact:true}).tap();
  await page.waitForURL('**/workspace/'+id);
  if(firstTime){
    await page.getByLabel('Import resume PDF').setInputFiles({name:'Resume.pdf',mimeType:'application/pdf',buffer:pdf});
    await page.getByText('Import resume PDF',{exact:true}).waitFor({state:'detached'});
    await page.waitForFunction(()=>!document.querySelector('input[accept=".pdf,application/pdf"]'));
    assert.ok(imported);
  }
  await page.getByRole('button',{name:'Paste',exact:true}).tap();
  await page.getByText(/Press and hold inside/).waitFor();
  await page.getByLabel('Target job description').fill('Acme seeks a Backend Engineer. Java and SQL required. Manage client onboarding.');
  const open=page.getByRole('button',{name:'Quick Resume',exact:true});
  await open.click();
  const dialog=page.getByRole('dialog',{name:'Quick Resume'});
  const review=dialog.getByRole('button',{name:/^Review \(/});
  await review.tap();
  await dialog.getByText(/AI unavailable/).waitFor();
  assert.equal(await dialog.getByLabel('Keep Java').isChecked(),false);
  await dialog.getByRole('link',{name:'Download PDF'}).waitFor();
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await dialog.getByLabel('Close Quick Resume').click();
  await open.click();
  await dialog.getByRole('button',{name:'Zoom in'}).tap();
  await dialog.getByRole('button',{name:'Fit page'}).tap();
  await dialog.locator('canvas[data-ready=true]').first().waitFor();
  await review.tap();
  await dialog.getByText(/AI draft ready/).waitFor();
  const download=dialog.getByRole('button',{name:'Download PDF'});
  assert.ok(await download.isDisabled());
  assert.equal(await dialog.getByLabel('Keep SQL').isChecked(),false);
  await dialog.getByRole('button',{name:/^Verify /}).tap();
  assert.equal(await dialog.getByLabel('Keep Java').isChecked(),false);
  await dialog.getByRole('button',{name:/^All /}).tap();
  await dialog.getByText(/File name & layout/).tap();
  assert.ok(await dialog.getByLabel(/Compact spacing/).isVisible());
  await dialog.getByLabel('Keep Java').check();
  await dialog.getByLabel('Keep Client onboarding').check();
  const confirm=dialog.getByLabel(/I confirm/);
  await confirm.check();
  await dialog.getByLabel('JD qualification wording').fill('Onboarded clients');
  assert.ok(await download.isDisabled());
  await confirm.check();
  const link=dialog.getByRole('link',{name:'Download PDF'});
  await link.waitFor();
  await dialog.getByRole('button',{name:'Share PDF'}).tap();
  const shared=await page.evaluate(()=>window.sharedPdf);
  assert.ok(shared[1]>500);
  assert.equal(shared[0],await link.getAttribute('download'));
  await dialog.getByRole('button',{name:'PDF preview'}).tap();
  await dialog.locator('canvas[data-ready=true]').first().waitFor();
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const [file]=await Promise.all([page.waitForEvent('download'),link.tap()]);
  assert.match(file.suggestedFilename(),/Backend_Engineer.*Acme.pdf$/);
  assert.equal(readFileSync(await file.path()).subarray(0,5).toString(),'%PDF-');
  await page.setViewportSize({width:1280,height:850});
  assert.ok(await dialog.getByLabel('I confirm',{exact:false}).isChecked());
  await page.setViewportSize({width,height:740});
  await dialog.getByRole('button',{name:'Save a copy'}).tap();
  await page.waitForURL('**/workspace/'+copyId);
  assert.equal(requests,2);
  assert.equal(saved.resumeData.experience[0].description[0],'Delivered APIs');
  assert.deepEqual(saved.resumeData.skills[0].items.map(x=>x.name),['Java']);
  assert.ok(Object.values(saved.resumeData).includes('Onboarded clients'));
  console.log(engine.name(),width,firstTime?'PDF import':'Saved resume','Quick Resume review, share, download and copy passed');
 }finally{await browser.close();}
}
async function desktopJourney(){
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.addInitScript(({token,user})=>{localStorage.setItem('token',token);localStorage.setItem('userInfo',JSON.stringify(user));},{token:user.token,user});
  let current=structuredClone(resume),offline=true,failSharing=true;
  current.isPublic=true;
  current.resumeData.sections.push({key:'custom_test',title:'Community',isCustom:true,type:'text'});
  current.resumeData.custom_test='Volunteering';
  await context.route('**/api/**',r=>{
   if(r.request().url().endsWith('/telemetry'))return r.fulfill({status:204});
   if(r.request().method()==='PUT'){
    const body=r.request().postDataJSON();
    if(offline || (failSharing && body.isPublic===false))return r.fulfill({status:503,json:{message:'Unavailable'}});
    current={...current,...body};
   }
   return r.fulfill({status:200,json:current});
  });
  await context.route('https://**/*',r=>r.abort());
  const page=await context.newPage();
  await page.goto(origin+'/workspace/'+id);
  await page.getByRole('button',{name:'AI Co-Pilot'}).waitFor();
  assert.equal(await page.getByRole('navigation',{name:'Workspace views'}).count(),0);
  await checkWidth(page);
  page.on('dialog',dialog=>dialog.accept());
  const button=name=>page.getByRole('button',{name,exact:true});
  const saved=()=>page.waitForResponse(r=>r.request().method()==='PUT'&&r.status()===200);
  const nameField=page.getByRole('textbox',{name:'Full Name',exact:true});
  await nameField.fill('');
  await nameField.pressSequentially('Example Two Names');
  const emailField=page.getByRole('textbox',{name:'Email',exact:true});
  await emailField.fill('');
  assert.equal(await nameField.inputValue(),'Example Two Names');
  assert.ok(await button('Download PDF').isDisabled());
  await emailField.fill('sample@example.invalid');
  const download=page.getByRole('link',{name:'Download PDF',exact:true});
  await download.waitFor();
  await button('Delete Community').click();
  await button('Retry save').waitFor();
  await page.reload();
  await button('Retry save').waitFor();
  assert.equal(await button('Delete Community').count(),0);
  offline=false;
  await Promise.all([saved(),button('Retry save').click()]);
  assert.equal(Object.hasOwn(current.resumeData,'custom_test'),false);
  assert.equal(current.resumeData.summary,'Developer');
  assert.equal(current.resumeData.personalInfo.name,'Example Two Names');
  assert.equal(await nameField.inputValue(),'Example Two Names');
  await button('Share').click();
  const toggle=page.getByRole('checkbox',{name:'Public Link'});
  await toggle.click();
  await page.getByText(/link may still be public/).waitFor();
  assert.ok(await toggle.isChecked());
  failSharing=false;
  await Promise.all([saved(),button('Retry sharing change').click()]);
  await page.getByText('Enable sharing to generate link.').waitFor();
  assert.equal(current.isPublic,false);
  assert.equal(await toggle.isChecked(),false);
  await button('Share').click();
  const canvas=page.locator('canvas[data-ready=true]').first();
  await canvas.waitFor();
  const worker=page.workers().find(w=>w.url().includes('/pdf.worker-'));
  assert.ok(worker,'Expected a dedicated PDF worker');
  const before=await canvas.elementHandle();
  await button('Formatting').click();
  const initialURL=await download.getAttribute('href');
  const updated=saved();
  await page.getByLabel('Size (pt)').selectOption('12');
  assert.equal(await download.count(),0,'stale file must be unavailable during an edit');
  assert.ok(await before.isVisible(),'retain the previous page while typesetting');
  await updated;
  await before.waitForElementState('hidden');
  await canvas.waitFor();
  assert.ok(page.workers().includes(worker),'Formatting should reuse the active PDF worker');
  assert.notEqual(await download.getAttribute('href'),initialURL);
  assert.equal(await page.getByRole('link',{name:'Open PDF'}).getAttribute('href'),await download.getAttribute('href'));
  const [latest]=await Promise.all([page.waitForEvent('download'),download.click()]);
  assert.equal(latest.suggestedFilename(),'Sample_resume.pdf');
  const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task=getDocument({data:new Uint8Array(readFileSync(await latest.path())),isEvalSupported:false});
  try{
    const pdf=await task.promise;
    const text=await (await pdf.getPage(1)).getTextContent();
    const name=text.items.find(item=>item.str==='EXAMPLE TWO NAMES');
    assert.ok(name && name.height>28,'download must contain the current name and 12pt layout');
  }finally{await task.destroy()}
  await button('Zoom in').click();
  await button('Fit page').click();
  assert.equal(await download.getAttribute('href'),await page.getByRole('link',{name:'Open PDF'}).getAttribute('href'));
  console.log('Reload recovery, custom deletion, sharing retry and preview worker reuse PASS');
  await button('Choose template').click();
  const previews=page.locator('img[src$="-preview.webp"]');
  assert.equal(await previews.count(),3);
  for(const image of await previews.all()){
   await image.scrollIntoViewIfNeeded();
   await image.evaluate(el=>el.decode());
  }
  await button('Close templates').click();
  // Use a real multipage layout and verify navigation does not regenerate the file.
  await button('Expand Experience').click();
  const description=page.getByPlaceholder('• Developed X using Y resulting in Z...');
  await description.fill(Array.from({length:70},(_,i)=>'Tested request '+i+' for missing input and verified the response to incorrect account information.').join('\n'));
  const next=button('Next page');
  await next.waitFor();
  const multiURL=await download.getAttribute('href');
  await next.click();
  await page.getByText(/^Page 2 of /).waitFor();
  await page.locator('canvas[data-ready=true][aria-label^="PDF page 2 of"]').waitFor();
  await button('Previous page').click();
  await page.getByText(/^Page 1 of /).waitFor();
  assert.equal(await download.getAttribute('href'),multiURL);
  assert.equal(await previews.count(),0);
  console.log('desktop 1440px resizable workspace and template previews PASS');
 }finally{await browser.close();}
}
async function compactPreviewJourney() {
  const data = {
    personalInfo: { firstName: 'Example', lastName: 'Student' },
    summary: 'Developer',
    experience: [
      {
        position: 'Intern',
        description: Array.from({length:23}, (_,i)=>
          'Tested C++ diagnostic utility '+(i+1)+' for telemetry simulation, using automated regression tests and input validation to improve software reliability.',
        ),
      },
    ],
    sections: [
      { key: 'summary', title: 'Summary' },
      { key: 'experience', title: 'Experience' },
    ],
  };
  const resume = {
    _id: id,
    title: 'Sample resume',
    templateName: 'jakes-resume',
    documentStyle: { margins: 'standard', fontSize: 11, lineSpacing: 'standard' },
    resumeData: data,
  };
  const jd =
    'Build unit tests to verify AI solutions. Proficiency in at least one modern programming language, such as Python, JavaScript, TypeScript, Java, C, C#, C++, Go, Kotlin, Swift, or React.';
  const b = await chromium.launch({ headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1360, height: 850 }, acceptDownloads: true });
    await p.addInitScript((u) => {
      localStorage.setItem('token', u.token);
      localStorage.setItem('userInfo', JSON.stringify(u));
    }, user);
    await p.route('https://**/*', (r) => r.abort());
    await p.route('**/api/**', async (r) => {
      const path = new URL(r.request().url()).pathname;
      if (path.endsWith('quick-resume')) {
        await new Promise((res) => setTimeout(res, 850));
        return r.fulfill({
          json: {
            success: true,
            summary:
              'Software developer with experience in automated regression tests for telemetry simulation.',
            edits: [],
            additions: [],
          },
        });
      }
      return r.fulfill({ json: resume });
    });
    await p.goto(origin + '/workspace/' + id);
    await p.getByRole('button', { name: 'AI Co-Pilot' }).click();
    await p.getByLabel('Target job description').fill(jd);
    await p.getByRole('button', { name: 'Quick Resume' }).click();
    const d = p.getByRole('dialog');
    await d.getByText(/AI draft ready/).waitFor();
    await d.locator('canvas[data-ready=true]').first().waitFor({ timeout: 15000 });
    await d.getByText('1 page', { exact: true }).waitFor();
    await d.locator('canvas[data-ready=true]').first().waitFor();
    assert.ok(await d.getByLabel(/Compact spacing/).isChecked());
    assert.equal(await d.getByText(/Preview unavailable/).count(), 0);
    await d.getByRole('alert').filter({hasText:/email or phone/}).waitFor();
    assert.ok(await d.getByRole('button',{name:'Download PDF'}).isDisabled());
    console.log('Compact Quick Resume preview and contact check PASS');
  } finally {
    await b.close();
  }
}
try{
 let ready=false;
 for(let i=0;i<100;i++){try{if((await fetch(origin)).ok){ready=true;break;}}catch{}await delay(100);}
 assert.ok(ready,'Preview server did not start');
 await quickJourney(chromium,320,true);
 await quickJourney(webkit,390);
 await mobileJourney(chromium,'Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36 TwitterAndroid',320);
 await mobileJourney(webkit,'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Twitter for iPhone',390);
 await compactPreviewJourney();
 await desktopJourney();
 await guestJourney();
}finally{server.kill();}
