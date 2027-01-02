import { v4 as uuidv4 } from 'uuid';

export function importedResumeData(imported) {
  const baseSections = [
    { key: 'personalDetails', title: 'Personal Details', isCustom: false },
    { key: 'summary', title: 'Professional Summary', isCustom: false },
    { key: 'experience', title: 'Experience', isCustom: false },
    { key: 'education', title: 'Education', isCustom: false },
    { key: 'projects', title: 'Projects', isCustom: false },
    { key: 'skills', title: 'Skills', isCustom: false },
    { key: 'certifications', title: 'Certifications', isCustom: false }
  ];
  const customDataPayload = {};
  const customSections = (Array.isArray(imported.customSections) ? imported.customSections : [])
    .map((section) => ({
      ...section,
      title: section.title || 'Imported Content',
      items: Array.isArray(section.items) ? section.items.map((item) => String(item)) : []
    }))
    .filter((section) => section.items.length > 0 || section.text);
  const dynamicSections = [...baseSections];

  // Keep the raw extracted text as private import metadata below.
  // Do not add it to the rendered section list: doing so duplicates the
  // structured resume content in the editor preview and exported resume.

  customSections.forEach((section) => {
    const key = 'custom_' + uuidv4().slice(0, 8);
    const isList = section.items.length > 0;
    const text=typeof section.text==='string'?section.text.trim():'';
    const itemText=section.items.join('\n').trim();
    const bullets=text&&!section.items.some(x=>x.trim()===text)&&text!==itemText?[text,...section.items]:section.items;
    dynamicSections.push({ key, title: section.title, isCustom: true, type: isList ? 'list' : 'text' });
    customDataPayload[key] = isList
      ? [{ title: '', date: '', bulletPoints: bullets, id: uuidv4() }]
      : (section.text || '');
  });
  const normalizedSkills = (Array.isArray(imported.skills) ? imported.skills : []).map((category) => ({
    id: category.id || uuidv4(),
    category: category.category || '',
    items: (Array.isArray(category.items) ? category.items : []).map((item) => ({
      id: typeof item === 'object' && item !== null && item.id ? item.id : uuidv4(),
      name: typeof item === 'string' ? item : (item?.name || '')
    })).filter((item) => item.name)
  }));
  return {
    personalInfo: imported.personalInfo || {
      firstName: '', lastName: '', email: '', phone: '',
      linkedin: '', github: '', location: ''
    },
    summary: imported.summary || '',
    experience: (Array.isArray(imported.experience) ? imported.experience : []).map((item) => ({ ...item, id: item.id || uuidv4() })),
    education: (Array.isArray(imported.education) ? imported.education : []).map((item) => ({ ...item, id: item.id || uuidv4() })),
    projects: (Array.isArray(imported.projects) ? imported.projects : []).map((item) => ({ ...item, id: item.id || uuidv4() })),
    skills: normalizedSkills,
    certifications: (Array.isArray(imported.certifications) ? imported.certifications : []).map((item) => ({ ...item, id: item.id || uuidv4() })),
    ...customDataPayload,
    sections: dynamicSections,
    ...(imported.importedText ? { importedText: imported.importedText } : {}),
    ...(imported.importSource ? { importSource: imported.importSource } : {})
  };
}
