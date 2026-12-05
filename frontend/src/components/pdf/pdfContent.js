export const pointText=value=>typeof value==='string'?value.trim():['text','description','content','name'].map(k=>typeof value?.[k]==='string'?value[k].trim():'').find(Boolean)||'';
export function pdfBulletLines(value){
  return (Array.isArray(value)?value:typeof value==='string'?value.split(/\r?\n/):[]).map(pointText).filter(Boolean).map(v=>v.replace(/^\s*[•]\s*/,'')).filter(Boolean);
}
export const entryLines=(entry,preferred='description')=>pdfBulletLines(typeof entry==='string'?entry:entry?.[preferred]??entry?.description??entry?.bulletPoints??entry?.text);
export const skillText=group=>typeof group==='string'?group:(Array.isArray(group?.items)?group.items:[]).map(item=>typeof item==='string'?item:typeof item?.name==='string'?item.name:'').filter(Boolean).join(', ');
