export function pdfFilename(title, data = {}) {
  const person = data.personalInfo || data.personalDetails || {};
  const name = person.name || [person.firstName, person.lastName].filter(Boolean).join(' ');
  const label = String(title || '').trim().replace(/(?:\.pdf)+$/i, '');
  const base = !label || /^(?:untitled|imported) resume$/i.test(label)
    ? [name, 'Resume'].filter(Boolean).join(' ') : label;
  const safe = base.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}_.-]+/gu,'_').replace(/^[._]+|[._]+$/g,'');
  return (Array.from(safe).slice(0,90).join('') || 'Resume') + '.pdf';
}
