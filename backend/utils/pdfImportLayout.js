const fs = require('node:fs/promises');
const path = require('node:path');

const MAX_PAGES = 50;
const MAX_CHARS = 100000;
const limitError = () => Object.assign(new Error('This PDF contains too much text or too many pages. Split it into smaller files and retry.'), {code:'PDF_TEXT_LIMIT_EXCEEDED'});

// PDF.js text items include the actual glyph advances and inferred spaces.
// Preserve literal punctuation (notably C++, percent signs and URL escapes).
const sectionHeading = /^(?:(?:generative ai|ai|machine learning)\s+projects\s*:?$|(?:(?:professional|technical|work|key|personal|core|relevant)\s+)?(?:experience|skills|education|projects|summary|certifications|languages|profile|contact|awards|interests|achievements|employment|tools|references|competencies)\s*:?$)/i;

// Require two aligned section headings before treating a wide gap as a
// gutter. A lone date or link on the right is still part of its entry.
function readingOrder(rows) {
  for (let index=0;index<rows.length;index++) {
    const items=rows[index].items.filter(i=>i.text.trim());
    for (let i=1;i<items.length;i++) {
      const prev=items[i-1], next=items[i];
      if (items.length>12) break;
      if (next.x-prev.x-prev.width < 3*Math.max(prev.height,next.height)) continue;
      const heading=parts=>sectionHeading.test(parts.map(item=>item.text.trim()).join(' '));
      if (!heading(items.slice(0,i)) || !heading(items.slice(i))) continue;
      const left=[], right=[], cut=next.x-next.height;
      for (const row of rows.slice(index)) {
        const before=[], after=[];
        for (const part of row.items) (part.x<cut ? before : after).push(part);
        if (before.length) left.push({items:before});
        if (after.length) right.push({items:after});
      }
      return [...rows.slice(0,index),...left,...right];
    }
  }
  return rows;
}

function rowsFromTextItems(items, page) {
  const fragments = items.filter(item => typeof item.str === 'string' && item.transform?.length === 6)
    .map(item => ({
      text:item.str, x:item.transform[4], y:item.transform[5], font:item.fontName||'',
      width:Math.abs(item.width || 0), height:Math.abs(item.height || item.transform[3] || 10)
    }))
    .filter(item => item.text.length && Number.isFinite(item.x) && Number.isFinite(item.y));
  fragments.sort((a,b)=>b.y-a.y||a.x-b.x);
  const rows=[];
  for(const item of fragments){
    const row=rows.at(-1);
    const tolerance=Math.max(0.8,Math.min(2.5,item.height*0.18));
    if(row && Math.abs(row.y-item.y)<=tolerance) row.items.push(item);
    else rows.push({y:item.y,items:[item]});
  }
  for (const row of rows) row.items.sort((a,b)=>a.x-b.x);
  return readingOrder(rows).map(row=>{
    const seen=new Map();
    let value='', end=null, previousHeight=0;
    for(const item of row.items){
      const prior=seen.get(item.text);
      if (prior && item.width>0 && Math.abs(prior.x-item.x)<0.5 &&
          Math.abs(prior.y-item.y)<0.5 && Math.abs(prior.width-item.width)<0.5) continue;
      seen.set(item.text,item);
      const wordBoundary=/\p{Ll}{2}$/u.test(value) && /^\p{Lu}\p{Ll}/u.test(item.text);
      const gap=end===null?0:item.x-end;
      if(value && !/\s$/u.test(value) && !/^\s/u.test(item.text) &&
         gap>Math.max(0.6,Math.min(previousHeight||item.height,item.height)*(wordBoundary?0.075:0.12))) value+=' ';
      value+=item.text;
      end=Math.max(end??item.x,item.x+item.width);
      previousHeight=item.height;
    }
    const dominant=row.items.reduce((best,item)=>item.text.trim().length>best.text.trim().length?item:best,row.items[0]);
    return {text:value.replace(/[^\S\r\n]+/gu,' ').trim(),indent:row.items[0].x,font:dominant.font};
  }).filter(row=>row.text).map((row,i)=>({page,line:i+1,...row}));
}

async function extractPdfLayout(filePath){
  const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
  const root=path.dirname(require.resolve('pdfjs-dist/package.json'));
  const task=getDocument({
    data:new Uint8Array(await fs.readFile(filePath)),
    isEvalSupported:false, disableFontFace:true, useSystemFonts:true, verbosity:0,
    standardFontDataUrl:path.join(root,'standard_fonts')+path.sep,
    cMapUrl:path.join(root,'cmaps')+path.sep, cMapPacked:true
  });
  const output=[];
  let chars=0;
  try{
    const doc=await task.promise;
    if(doc.numPages>MAX_PAGES)throw limitError();
    for(let pageNumber=1;pageNumber<=doc.numPages;pageNumber++){
      const page=await doc.getPage(pageNumber);
      const content=await page.getTextContent();
      for(const row of rowsFromTextItems(content.items,pageNumber)){
        chars+=row.text.length+1;
        if(chars>MAX_CHARS)throw limitError();
        output.push(row);
      }
      page.cleanup();
    }
    return output;
  }finally{
    await task.destroy();
  }
}

module.exports={extractPdfLayout,rowsFromTextItems};
