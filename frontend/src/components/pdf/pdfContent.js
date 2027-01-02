export const pointText=value=>typeof value==='string'?value.trim():['text','description','content','name'].map(k=>typeof value?.[k]==='string'?value[k].trim():'').find(Boolean)||'';
export function pdfBulletLines(value){
  return (Array.isArray(value)?value:typeof value==='string'?value.split(/\r?\n/):[]).map(pointText).filter(Boolean).map(v=>v.replace(/^\s*[•]\s*/,'')).filter(Boolean);
}
export const entryLines=(entry,preferred='description')=>pdfBulletLines(typeof entry==='string'?entry:entry?.[preferred]??entry?.description??entry?.bulletPoints??entry?.text);
export const skillText=group=>typeof group==='string'?group:(Array.isArray(group?.items)?group.items:[]).map(item=>typeof item==='string'?item:typeof item?.name==='string'?item.name:'').filter(Boolean).join(', ');

export const sectionTitles = {
  personalDetails: 'Personal Details', summary: 'Professional Summary', experience: 'Experience',
  projects: 'Projects', skills: 'Skills', education: 'Education', certifications: 'Certifications',
};

const list = value => Array.isArray(value) ? value : [];
const filled = value => typeof value === 'string' && Boolean(value.trim());
const fields = {
  experience: ['position','title','jobTitle','company','location','startDate','endDate','link'],
  projects: ['name','title','subtitle','date','link'],
  education: ['institution','degree','fieldOfStudy','location','startDate','endDate'],
  certifications: ['name','issuer','date'],
};

// A single view of printable content for all templates and the download check.
// Preserve manual order. Only recover known built-ins, never arbitrary import metadata.
export function printableResume(source) {
  const data = {...source};
  const sections = [];
  const seen = new Set();
  const add = section => {
    const key = section?.key;
    if (!filled(key) || seen.has(key) || key === 'personalDetails' ||
        section.hidden === true || section.isVisible === false) {
      if (key) seen.add(key);
      return;
    }
    const builtin = Object.hasOwn(sectionTitles,key);
    if (!builtin) {
      // Older imported sections can have arbitrary keys. Only explicitly declared,
      // non-reserved user sections may be printed.
      if (!section.isCustom || !Object.hasOwn(source,key) ||
          /^(?:importedText|importSource|personalInfo|sections|__proto__|constructor|prototype)$/i.test(key)) return;
    }
    seen.add(key);
    const value = source[key];
    if (key === 'summary' || (!builtin && section.type === 'text')) {
      if (!filled(value)) return;
    } else {
      const items = list(value).filter(row => {
        if (!row) return false;
        if (key === 'skills') return filled(skillText(row));
        if (!builtin) return filled(pointText(row)) || filled(row.title) || filled(row.date) ||
          filled(row.link) || entryLines(row,'bulletPoints').length;
        return fields[key].some(field=>filled(row[field])) ||
          (['experience','projects','education'].includes(key) && entryLines(row).length);
      });
      if (!items.length) return;
      data[key] = items;
    }
    const title = filled(section.title) ? section.title.trim() : sectionTitles[key] || 'Additional Information';
    sections.push({...section,title,key,isCustom:!builtin});
  };
  list(source.sections).forEach(add);
  Object.keys(sectionTitles).forEach(key=>add({key}));
  return {...data,sections};
}
