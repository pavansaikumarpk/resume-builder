import {sectionTitles,pointText} from '../components/pdf/pdfContent.js';

const list = v => Array.isArray(v) ? v : [];
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const builtins = ['personalDetails','summary','experience','education','projects','skills','certifications'];

// Restore editable fields on load without mutating a recovered draft or scheduling a save.
export function editorData(value) {
  const data = object(value) ? {...value} : {};
  const sections = new Map();
  for (const section of list(data.sections)) {
    const key = section?.key;
    if (typeof key !== 'string' || !key.trim() || !builtins.includes(key) && !section.isCustom) continue;
    if (sections.has(key)) {
      if (section.hidden || section.isVisible === false) sections.get(key).hidden=true;
      continue;
    }
    sections.set(key,{...section, isCustom:!builtins.includes(key),
      title:typeof section.title==='string' && section.title.trim() ? section.title : sectionTitles[key] || 'Additional Information'});
  }
  for (const key of builtins) {
    if (!sections.has(key)) sections.set(key,{key,title:sectionTitles[key],isCustom:false});
  }
  data.sections=[...sections.values()];
  if (!object(data.personalInfo) && object(data.personalDetails)) data.personalInfo={...data.personalDetails};
  for (const key of ['experience','projects','education','certifications']) {
    if (!Array.isArray(data[key])) continue;
    data[key]=data[key].filter(Boolean).map(item=>{
      if (typeof item==='string') {
        const field={experience:'position',projects:'name',education:'institution',certifications:'name'}[key];
        return {[field]:item};
      }
      return item;
    });
  }
  if (Array.isArray(data.skills)) {
    data.skills=data.skills.filter(Boolean).map((group,i)=>{
      const legacy=typeof group==='string';
      const items=legacy?[group]:Array.isArray(group.items)?group.items:group.name?[group.name]:[];
      return {...(legacy?{}:group),id:group.id||'legacy-category-'+i,
        category:group.category || (legacy?'General':'Skills'),
        items:items.filter(Boolean).map((item,j)=>({
          ...(object(item)?item:{}),id:item.id||'legacy-skill-'+i+'-'+j,name:pointText(item)
        }))};
    });
  }
  return data;
}

export function editorLines(value) {
  return Array.isArray(value) ? value.map(item=>typeof item==='string'?item:pointText(item)).join('\n') : value || '';
}
