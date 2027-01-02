const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {extractPdfLayout,rowsFromTextItems}=require('../utils/pdfImportLayout');
const {structureFromSource}=require('../utils/importFallback');
const {matchesSchema,sourceGrounded}=require('../utils/importQuality');
const {importResume,parseResumeWithAI}=require('../controllers/import-controller');
const pythonAI=require('../utils/pythonAI');
const axios=require('axios');

// Minimal real PDF with TJ positional word spacing (without space glyphs),
// mixed font runs, and literal '+'/'%' characters. No external test tools.
async function makePdf(t){
 const stream=[
  'BT /F1 16 Tf 40 760 Td (Example Student) Tj ET',
  'BT /F1 10 Tf 40 740 Td (example+test@example.com | +91 99999 12345) Tj ET',
  'BT /F2 12 Tf 40 720 Td (Professional Summary) Tj ET',
  'BT /F1 10 Tf 40 700 Td [(Creative) -250 (screenwriter) -250 (and) -250 (independent) -250 (filmmaker)] TJ ET',
  'BT /F2 12 Tf 40 680 Td (Skills) Tj ET',
  'BT /F1 10 Tf 40 660 Td (Programming: C++, C#, Python) Tj ET',
  'BT /F1 10 Tf 40 640 Td (Tools: 100% testing, A+B) Tj ET',
  'BT /F2 12 Tf 40 620 Td (Education) Tj ET',
  'BT /F1 10 Tf 40 600 Td (Example University 2022-2026) Tj ET',
  'BT /F1 10 Tf 40 580 Td (Bachelor of Technology) Tj ET'
 ].join('\n');
 const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  '<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream'
 ];
 let pdf='%PDF-1.4\n',offsets=[0];
 for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 const xref=Buffer.byteLength(pdf);
 pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'resume-pdf-test-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'resume.pdf');await fs.writeFile(file,pdf);return file;
}
test('real PDF retains layout order, inferred spaces, email plus and technical symbols',async t=>{
 const lines=await extractPdfLayout(await makePdf(t));
 assert.equal(lines[0].text,'Example Student');
 assert.equal(lines[1].text,'example+test@example.com | +91 99999 12345');
 assert.equal(lines[3].text,'Creative screenwriter and independent filmmaker');
 assert.equal(lines[5].text,'Programming: C++, C#, Python');
 assert.equal(lines[6].text,'Tools: 100% testing, A+B');
 assert.equal(lines[9].text,'Bachelor of Technology');
});
test('positioned adjacent glyph fragments stay joined but a word gap adds a space',()=>{
 const item=(str,x,width)=>({str,width,height:10,transform:[10,0,0,10,x,100]});
 assert.equal(rowsFromTextItems([item('Java',10,20),item('Script',30,25),item('API',59,15)],1)[0].text,'JavaScript API');
});
test('local parser preserves factual content when multiple experience headers use different font',()=>{
 const texts=[
  ['Example Student','head'],['Example City, Country | example@example.com','body'],
  ['Creative & Content Experience','head'],['Independent Filmmaker','head'],['- Wrote five scripts.','body'],
  ['Social Media Lead','head'],['- Produced event videos.','body'],
  ['Selected Creative Projects','head'],['Short Film','head'],['- Created a short film.','body'],
  ['Skills','head'],['Narrative Craft: Screenwriting, Dialogue Writing','body'],
  ['Awards','head'],['Example Award','body']
 ];
 const lines=texts.map(([text,font],i)=>({page:1,line:i+1,text,font,indent:40}));
 const resume=structureFromSource(lines);
 assert.equal(matchesSchema(resume),true);
 assert.equal(sourceGrounded(resume,lines),true);
 assert.equal(resume.personalInfo.location,'Example City, Country');
 assert.equal(resume.experience.length,2);
 assert.equal(resume.experience[1].position,'Social Media Lead');
 assert.deepEqual(resume.projects[0].description,['Created a short film.']);
 assert.deepEqual(resume.skills[0].items,[{name:'Screenwriting'},{name:'Dialogue Writing'}]);
 assert.equal(resume.customSections[0].title,'Awards');
});
test('ambiguous experience boundaries are preserved under their original heading',()=>{
 const lines=['Experience','A role','- Did work','Maybe continuation or employer','- Other work'].map((text,i)=>({page:1,line:i+1,text}));
 const result=structureFromSource(lines);
 assert.equal(result.experience.length,0);
 assert.equal(result.customSections[0].text,lines.slice(1).map(x=>x.text).join('\n'));
});
test('controller populates editable fields and retains source when all AI providers are unavailable',async t=>{
 const file=await makePdf(t);
 const oldEngine=process.env.AI_ENGINE, oldKey=process.env.GROQ_API_KEY;
 delete process.env.AI_ENGINE;delete process.env.GROQ_API_KEY;
 t.after(()=>{if(oldEngine===undefined)delete process.env.AI_ENGINE;else process.env.AI_ENGINE=oldEngine;if(oldKey===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=oldKey;});
 let status,payload;
 await importResume({file:{path:file}},{status(value){status=value;return this;},json(data){payload=data;return this;}});
 assert.equal(status,200);
 assert.equal(payload.resumeData.personalInfo.firstName,'Example');
 assert.equal(payload.resumeData.personalInfo.email,'example+test@example.com');
 assert.equal(payload.resumeData.personalInfo.phone,'+91 99999 12345');
 assert.equal(payload.resumeData.summary,'Creative screenwriter and independent filmmaker');
 assert.equal(payload.resumeData.skills[0].items[0].name,'C++');
 assert.equal(payload.resumeData.education[0].degree,'Bachelor of Technology');
 assert.equal(payload.resumeData.importSource.structured,false);
 assert.ok(payload.resumeData.importedText.includes('C++, C#, Python'));
 assert.ok(payload.warning.includes('basic formatting'));
});
test('invalid Python response retries configured Groq and validates its source',async t=>{
 const source=[{page:1,line:1,text:'Example Student'},{page:1,line:2,text:'Creative writer'}];
 const expected={personalInfo:{firstName:'Example',lastName:'Student',email:'',phone:'',linkedin:'',github:'',location:''},summary:'Creative writer',experience:[],education:[],projects:[],skills:[],certifications:[],customSections:[]};
 const oldKey=process.env.GROQ_API_KEY;process.env.GROQ_API_KEY='fictional-test-key';
 t.after(()=>{if(oldKey===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=oldKey;});
 t.mock.method(pythonAI,'enabled',()=>true);
 t.mock.method(pythonAI,'invoke',async()=>({...expected,summary:'Invented achievement'}));
 const post=t.mock.method(axios,'post',async()=>({data:{choices:[{finish_reason:'stop',message:{content:JSON.stringify(expected)}}]}}));
 const result=await parseResumeWithAI(source);
 assert.deepEqual(result.resume,expected);
 assert.equal(post.mock.callCount(),1);
});

test('overlay glyphs, small name spaces and genuinely repeated words',()=>{
 const item=(str,x,width)=>({str,width,height:10,transform:[10,0,0,10,x,100]});
 const read=items=>rowsFromTextItems(items,1).map(row=>row.text);
 assert.deepEqual(read([item('Python',10,30),item('Python',10.2,30),item('Python',44,30)]),['Python Python']);
 assert.deepEqual(read([item('Asha',10,20),item('Rao',31,15)]),['Asha Rao']);
 assert.deepEqual(read([item('a+',10,10),item('b@example.org',20.9,66)]),['a+b@example.org']);
});
test('column headers establish column reading order without splitting right-aligned dates',()=>{
 const item=(str,x,y)=>({str,width:str.length*5,height:10,transform:[10,0,0,10,x,y]});
 const items=[item('Asha Rao',30,120),item('Skills',30,100),item('Experience',250,100),
 item('Python',30,86),item('Acme',250,86),item('2020',490,86),item('SQL',30,72),item('Built APIs',250,72)];
 assert.deepEqual(rowsFromTextItems(items,1).map(x=>x.text),['Asha Rao','Skills','Python','SQL','Experience','Acme 2020','Built APIs']);
});
test('AI project headings end the employment section',()=>{
 const lines=['Experience','Engineering Intern','- Wrote regression tests','Generative AI Projects','Document Search','- Built search'].map((text,i)=>({page:1,line:i+1,text,font:text.startsWith('-')?'body':'head',indent:40}));
 const result=structureFromSource(lines);
 assert.equal(result.experience.length,1);
 assert.deepEqual(result.projects[0].description,['Built search']);
});

test('Degree-first education retains school, dates and supporting details',()=>{
 const {education}=structureFromSource(['Education','B.Tech 2022 – 2026','Example University','Honors'].map(text=>({text})));
 const row=education[0];
 assert.deepEqual([row.degree,row.institution,row.startDate,row.endDate],['B.Tech','Example University','2022','2026']);
 assert.deepEqual(row.description,['Honors']);
});
test('Text import validates input and preserves original lines on fallback',async t=>{
 const {importText}=require('../controllers/import-controller');
 const res={status(code){this.code=code;return this},json(body){this.body=body}};
 for(const text of [null,[],{},'short','x'.repeat(100001)]){
   await importText({body:{text}},res);assert.equal(res.code,400);
 }
 const text='Example Candidate\nSummary\n'+('Sample text. '.repeat(4200)).trim();
 await importText({body:{text}},res);
 assert.equal(res.code,200);
 assert.equal(res.body.resumeData.importSource.parser,'text+local');
 assert.equal(res.body.resumeData.importedText,text);
});
