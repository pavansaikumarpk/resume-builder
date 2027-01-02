import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { createServer } from 'vite';
import { renderToBuffer } from '@react-pdf/renderer';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

test('Each template exports complete, extractable sections even with incomplete section metadata', async t => {
  const vite = await createServer({
    configFile: false, server: {middlewareMode:true, hmr:false, watch:null},
    optimizeDeps: {noDiscovery:true}, appType:'custom'
  });
  t.after(() => vite.close());
  const {ResumePDF} = await vite.ssrLoadModule('/src/components/pdf/ResumePDF.jsx');
  const data = {
    personalInfo:{name:'Test Candidate',headline:'Software Engineer',website:'example.com',phone:'1234567890',email:'test@example.invalid'},
    education:[{institution:'Example University',degree:'B.Tech',description:['Department honors']}],
    skills:[{category:'Programming',items:['Python','SQL']}],
    summary:'Built end-to-end AI-powered tools with human-in-the-loop review.',
    projects:[{name:'Document search',description:['Reduced query latency by 35% using Redis.']}],
    certifications:[{name:'Cloud Fundamentals'}],
    custom_awards:[{text:'Design award',date:'2024'},'Research fellowship'],
    custom_empty:[],
    sections:[
      {key:'custom_awards',isCustom:true,title:'Awards',type:'bullets'},
      {key:'custom_empty',isCustom:true,title:'Empty Section',type:'list'},
      {key:'projects',title:'Projects'},
      {key:'projects',title:'Projects'}
    ]
  };
  for (const templateName of ['latex-classic','jakes-resume','harvard-ats']) {
    await t.test(templateName,async()=>{
      const bytes=await renderToBuffer(React.createElement(ResumePDF,{data,templateName}));
      const task=getDocument({data:Uint8Array.from(bytes),useSystemFonts:true,isEvalSupported:false});
      try {
        const doc=await task.promise;
        assert.equal(doc.numPages,1);
        const page=await doc.getPage(1);
        const {items}=await page.getTextContent();
        const name=items.find(item=>item.str.toLowerCase()==='test candidate');
        const headline=items.find(item=>item.str==='Software Engineer');
        assert.ok(name.transform[5]-headline.transform[5] >= headline.height,'contact header must clear the name');
        const text=items.map(item=>item.str).join(' ').replace(/\s+/g,' ');
        for (const term of ['Department honors','Software Engineer','example.com','Python','end-to-end','human-in-the-loop','1234567890','Cloud Fundamentals','Design award','2024','Research fellowship','35%']) {
          assert.equal(text.split(term).length,2,term+' must appear exactly once');
        }
        assert.doesNotMatch(text,/empty section/i);
      } finally {await task.destroy()}
    });
  }
});
