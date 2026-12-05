// Immutable review session: source indexes are stable even after accepted removals.
// Never search a different entry or silently apply against manually edited content.
const clean = v => typeof v === 'string' ? v.trim() : '';
const read = v => typeof v === 'string' ? clean(v) : clean(v?.text || v?.description || v?.content || v?.name);
const legacyRead = v => read(v).replace(/^\s*[•*-]\s*/, '');
const norm = v => read(v).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim();
const skillKey = v => {
  const k=clean(v).normalize('NFKC').toLowerCase().replace(/[\s._-]+/g,'');
  return ({js:'javascript',ts:'typescript',reactjs:'react',postgres:'postgresql',restapis:'restapi',restfulapi:'restapi',restfulapis:'restapi',node:'nodejs'})[k] || k;
};
const eq = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const field = item => ['description','bulletPoints','text'].find(k => item?.[k] !== undefined) || 'description';
const list = value => Array.isArray(value) ? [...value] : typeof value === 'string' ? value.split(/\r?\n/) : [];
const replace = (old, value) => old && typeof old === 'object' && !Array.isArray(old)
  ? {...old, [['text','description','content','name'].find(k => typeof old[k] === 'string') || 'text']:value} : value;
const safeKey = key => typeof key === 'string' && !key.startsWith('$') && !key.includes('.') && !['__proto__','constructor','prototype','personalInfo','personalDetails','importedText','importSource','sections','education','certifications'].includes(key);
const flat = (base,key) => base.sections?.find(s=>s.key===key)?.type === 'bullets';
const sectionIsVisible = (data,key) => !Array.isArray(data.sections)||!data.sections.length||data.sections.some(s=>s.key===key);
const titleType = (data,key) => data.sections?.find(s=>s.key===key)?.type;
const skillName = v => typeof v === 'string' ? clean(v) : clean(v?.name);
const allSkillNames = skills => list(skills).flatMap(c=>typeof c==='string'?[c]:list(c?.items).map(skillName));
const fail = message => ({ok:false,message});

function originalBulletIndex(item, requested, original, version) {
  const rows = list(item?.[field(item)]);
  const index = version===2 ? requested : rows.map((v,i)=>legacyRead(v)?i:-1).filter(i=>i>=0)[requested];
  if (!Number.isInteger(index)) return -1;
  const actual = version===2 ? read(rows[index]) : legacyRead(rows[index]);
  return actual===clean(original) ? index : -1;
}
function allBulletPoints(data) {
  const keys = new Set(['experience','projects',...(data.sections||[]).filter(s=>s.isCustom && ['list','bullets'].includes(s.type)).map(s=>s.key)].filter(key=>sectionIsVisible(data,key)));
  return [...keys].flatMap(key => list(data[key]).flatMap((item,i)=>flat(data,key)
    ? [{key,i,j:0,text:read(item)}]
    : list(item?.[field(item)]).map((v,j)=>({key,i,j,text:read(v)}))));
}
function duplicatePoint(data,key,i,j,value) {
  return allBulletPoints(data).some(p=>(p.key!==key||p.i!==i||p.j!==j)&&norm(p.text)&&norm(p.text)===norm(value));
}

export function applyReviewSelection(data,session,op) {
  if (!session || !data || !op?.id || session.history.some(h=>h.id===op.id)) return fail('This recommendation is no longer available.');
  const key=op.kind==='skill'||op.kind==='skillAdd'?'skills':op.sectionKey;
  if (!safeKey(key)) return fail('This section cannot be modified by AI.');
  const base=session.base, history=session.history;
  if (!sectionIsVisible(base,key)||!sectionIsVisible(data,key)) return fail('This section is not visible in the current resume. Run a new review.');
  const prior=history.filter(h=>h.key===key);
  const before=prior.length?prior[prior.length-1].after:base[key];
  if (!eq(data[key],before)||titleType(base,key)!==titleType(data,key)) return fail('This section was edited after review. Run a new review to protect your changes.');
  const value=clean(op.value);
  if (!['modify','remove','add'].includes(op.action)) return fail('Invalid recommendation action.');
  if (op.action!=='remove'&&!value) return fail('Enter nonempty content before applying.');
  let after, meta={};
  if (op.kind==='text') {
    if (clean(before)!==clean(op.original)) return fail('The source text has changed.');
    after=op.action==='remove'?'':value;
  } else if (op.kind==='bullet'||op.kind==='bulletAdd') {
    const src=list(base[key]), rows=list(before), i=op.itemIndex;
    if (!Number.isInteger(i)||i<0||i>=src.length) return fail('The original entry is missing.');
    const isFlat=flat(base,key);
    const offset=prior.filter(h=>h.meta.flatRemoved&&h.meta.itemIndex<i).length;
    const liveI=isFlat?i-offset:i;
    if (op.kind==='bulletAdd') {
      if (duplicatePoint(data,key,-1,-1,value)) return fail('That point is already present in the resume.');
      if (isFlat) return fail('Add a separate activity manually with its correct date.');
      if (!rows[liveI]) return fail('The original entry is missing.');
      const k=field(rows[liveI]), old=rows[liveI][k], bullets=list(old);
      bullets.push(value);
      rows[liveI]={...rows[liveI],[k]:Array.isArray(old)||old===undefined?bullets:bullets.join('\n')};
    } else if (isFlat) {
      if (read(src[i])!==clean(op.original)&&legacyRead(src[i])!==clean(op.original)) return fail('The original point does not match.');
      if (liveI<0||read(rows[liveI])!==read(src[i])) return fail('The original point has changed.');
      if (op.action==='remove') {rows.splice(liveI,1);meta={flatRemoved:true,itemIndex:i};}
      else {
        if (duplicatePoint(data,key,liveI,0,value)) return fail('This would duplicate another resume point.');
        rows[liveI]=replace(rows[liveI],value);
      }
    } else {
      const raw=originalBulletIndex(src[i],op.bulletIndex,op.original,session.version);
      if (raw<0||!rows[liveI]) return fail('The original point could not be identified.');
      const k=field(rows[liveI]), old=rows[liveI][k], bullets=list(old);
      const j=raw-prior.filter(h=>h.meta.bulletRemoved&&h.meta.itemIndex===i&&h.meta.sourceIndex<raw).length;
      if (j<0||read(bullets[j])!==read(list(src[i][field(src[i])])[raw])) return fail('The original point has changed.');
      if (op.action==='remove') {bullets.splice(j,1);meta={bulletRemoved:true,itemIndex:i,sourceIndex:raw};}
      else {
        if (duplicatePoint(data,key,liveI,j,value)) return fail('This would duplicate another resume point.');
        bullets[j]=replace(bullets[j],value);
      }
      rows[liveI]={...rows[liveI],[k]:Array.isArray(old)?bullets:bullets.join('\n')};
    }
    after=rows;
  } else if (op.kind==='skill'||op.kind==='skillAdd') {
    const rows=list(before);
    if (op.kind==='skillAdd') {
      if (allSkillNames(rows).some(n=>skillKey(n)===skillKey(value))) return fail('That skill is already present.');
      const category=clean(op.category)||'Relevant skills';
      const i=rows.findIndex(c=>typeof c==='object'&&clean(c?.category).toLowerCase()===category.toLowerCase());
      const item={id:op.newId,name:value};
      if (i<0) rows.push({id:op.newCategoryId,category,items:[item]});
      else rows[i]={...rows[i],items:[...list(rows[i].items),item]};
    } else {
      const i=op.categoryIndex,j=op.skillIndex, original=list(base.skills)[i];
      if (!Number.isInteger(i)||!Number.isInteger(j)||original===undefined) return fail('Original skill is missing.');
      const liveI=i-prior.filter(h=>h.meta.categoryRemoved&&h.meta.categoryIndex<i).length;
      const current=rows[liveI];
      if (typeof original==='string') {
        if (j!==0||clean(original)!==clean(op.original)||clean(current)!==clean(original)) return fail('The original skill has changed.');
        if (op.action==='remove') {rows.splice(liveI,1);meta={categoryRemoved:true,categoryIndex:i};}
        else {if (allSkillNames(rows.filter((_,idx)=>idx!==liveI)).some(n=>skillKey(n)===skillKey(value))) return fail('That skill is already present.');rows[liveI]=value;}
      } else {
        const currentItems=list(current?.items);
        const originalName=skillName(list(original?.items)[j]);
        const liveJ=j-prior.filter(h=>h.meta.skillRemoved&&h.meta.categoryIndex===i&&h.meta.skillIndex<j).length;
        if (!originalName||originalName!==clean(op.original)||skillName(currentItems[liveJ])!==originalName) return fail('The original skill has changed.');
        if (op.action==='remove') {currentItems.splice(liveJ,1);meta={skillRemoved:true,categoryIndex:i,skillIndex:j};}
        else {
          if (allSkillNames(rows.map((c,idx)=>idx===liveI?{...c,items:currentItems.filter((_,jdx)=>jdx!==liveJ)}:c)).some(n=>skillKey(n)===skillKey(value))) return fail('That skill is already present.');
          currentItems[liveJ]=typeof currentItems[liveJ]==='object'?{...currentItems[liveJ],name:value}:value;
        }
        // Keep empty category until the user removes it; original category indexes stay stable.
        rows[liveI]={...current,items:currentItems};
      }
    }
    after=rows;
  } else return fail('Unknown recommendation.');
  if (eq(after,before)) return fail('No change is needed.');
  return {ok:true,data:{...data,[key]:after},session:{...session,dismissed:(session.dismissed||[]).filter(id=>id!==op.id),history:[...history,{id:op.id,key,before,after,meta}]}};
}

export function undoReviewSelection(data,session) {
  const last=session?.history?.at(-1);
  if (!last) return fail('Nothing to undo.');
  if (!eq(data[last.key],last.after)) return fail('The section was edited after applying. Undo manually to preserve those edits.');
  const next={...data};
  if (last.before===undefined) delete next[last.key];else next[last.key]=last.before;
  return {ok:true,data:next,session:{...session,history:session.history.slice(0,-1)}};
}


export function reviewEvidenceTargets(base) {
  if (!base) return [];
  const sections=Array.isArray(base.sections)&&base.sections.length?base.sections:[{key:'experience',title:'Experience'},{key:'projects',title:'Projects'}];
  const keys=new Set();
  return sections.flatMap(s=>{
    const k=s?.key;
    if(!safeKey(k)||keys.has(k)||(!['experience','projects'].includes(k)&&!(s.isCustom&&s.type==='list')))return [];
    keys.add(k);
    return list(base[k]).flatMap((item,i)=>{
      if(!item||typeof item!=='object'||Array.isArray(item))return [];
      const title=clean(item.company||item.name||item.title||item.position);
      return title?[{id:k+':'+i,sectionKey:k,itemIndex:i,label:(s.title||k)+': '+title}]:[];
    });
  });
}
) && !key.includes('.') && !['__proto__','constructor','prototype','personalInfo','personalDetails','importedText','importSource','sections','education','certifications'].includes(key);
const flat = (base,key) => base.sections?.find(s=>s.key===key)?.type === 'bullets';
const titleType = (data,key) => data.sections?.find(s=>s.key===key)?.type;
const skillName = v => typeof v === 'string' ? clean(v) : clean(v?.name);
const allSkillNames = skills => list(skills).flatMap(c=>typeof c==='string'?[c]:list(c?.items).map(skillName));
const fail = message => ({ok:false,message});

function originalBulletIndex(item, requested, original, version) {
  const rows = list(item?.[field(item)]);
  const index = version===2 ? requested : rows.map((v,i)=>legacyRead(v)?i:-1).filter(i=>i>=0)[requested];
  if (!Number.isInteger(index)) return -1;
  const actual = version===2 ? read(rows[index]) : legacyRead(rows[index]);
  return actual===clean(original) ? index : -1;
}
function allBulletPoints(data) {
  const keys = new Set(['experience','projects',...(data.sections||[]).filter(s=>s.isCustom && ['list','bullets'].includes(s.type)).map(s=>s.key)]);
  return [...keys].flatMap(key => list(data[key]).flatMap((item,i)=>flat(data,key)
    ? [{key,i,j:0,text:read(item)}]
    : list(item?.[field(item)]).map((v,j)=>({key,i,j,text:read(v)}))));
}
function duplicatePoint(data,key,i,j,value) {
  return allBulletPoints(data).some(p=>(p.key!==key||p.i!==i||p.j!==j)&&norm(p.text)&&norm(p.text)===norm(value));
}

export function applyReviewSelection(data,session,op) {
  if (!session || !data || !op?.id || session.history.some(h=>h.id===op.id)) return fail('This recommendation is no longer available.');
  const key=op.kind==='skill'||op.kind==='skillAdd'?'skills':op.sectionKey;
  if (!safeKey(key)) return fail('This section cannot be modified by AI.');
  const base=session.base, history=session.history;
  const prior=history.filter(h=>h.key===key);
  const before=prior.length?prior[prior.length-1].after:base[key];
  if (!eq(data[key],before)||titleType(base,key)!==titleType(data,key)) return fail('This section was edited after review. Run a new review to protect your changes.');
  const value=clean(op.value);
  if (op.action!=='remove'&&!value) return fail('Enter nonempty content before applying.');
  let after, meta={};
  if (op.kind==='text') {
    if (clean(before)!==clean(op.original)) return fail('The source text has changed.');
    after=op.action==='remove'?'':value;
  } else if (op.kind==='bullet'||op.kind==='bulletAdd') {
    const src=list(base[key]), rows=list(before), i=op.itemIndex;
    if (!Number.isInteger(i)||i<0||i>=src.length) return fail('The original entry is missing.');
    const isFlat=flat(base,key);
    const offset=prior.filter(h=>h.meta.flatRemoved&&h.meta.itemIndex<i).length;
    const liveI=isFlat?i-offset:i;
    if (op.kind==='bulletAdd') {
      if (duplicatePoint(data,key,-1,-1,value)) return fail('That point is already present in the resume.');
      if (isFlat) return fail('Add a separate activity manually with its correct date.');
      if (!rows[liveI]) return fail('The original entry is missing.');
      const k=field(rows[liveI]), old=rows[liveI][k], bullets=list(old);
      bullets.push(value);
      rows[liveI]={...rows[liveI],[k]:Array.isArray(old)||old===undefined?bullets:bullets.join('\n')};
    } else if (isFlat) {
      if (read(src[i])!==clean(op.original)&&legacyRead(src[i])!==clean(op.original)) return fail('The original point does not match.');
      if (liveI<0||read(rows[liveI])!==read(src[i])) return fail('The original point has changed.');
      if (op.action==='remove') {rows.splice(liveI,1);meta={flatRemoved:true,itemIndex:i};}
      else {
        if (duplicatePoint(data,key,liveI,0,value)) return fail('This would duplicate another resume point.');
        rows[liveI]=replace(rows[liveI],value);
      }
    } else {
      const raw=originalBulletIndex(src[i],op.bulletIndex,op.original,session.version);
      if (raw<0||!rows[liveI]) return fail('The original point could not be identified.');
      const k=field(rows[liveI]), old=rows[liveI][k], bullets=list(old);
      const j=raw-prior.filter(h=>h.meta.bulletRemoved&&h.meta.itemIndex===i&&h.meta.sourceIndex<raw).length;
      if (j<0||read(bullets[j])!==read(list(src[i][field(src[i])])[raw])) return fail('The original point has changed.');
      if (op.action==='remove') {bullets.splice(j,1);meta={bulletRemoved:true,itemIndex:i,sourceIndex:raw};}
      else {
        if (duplicatePoint(data,key,liveI,j,value)) return fail('This would duplicate another resume point.');
        bullets[j]=replace(bullets[j],value);
      }
      rows[liveI]={...rows[liveI],[k]:Array.isArray(old)?bullets:bullets.join('\n')};
    }
    after=rows;
  } else if (op.kind==='skill'||op.kind==='skillAdd') {
    const rows=list(before);
    if (op.kind==='skillAdd') {
      if (allSkillNames(rows).some(n=>skillKey(n)===skillKey(value))) return fail('That skill is already present.');
      const category=clean(op.category)||'Relevant skills';
      const i=rows.findIndex(c=>typeof c==='object'&&clean(c?.category).toLowerCase()===category.toLowerCase());
      const item={id:op.newId,name:value};
      if (i<0) rows.push({id:op.newCategoryId,category,items:[item]});
      else rows[i]={...rows[i],items:[...list(rows[i].items),item]};
    } else {
      const i=op.categoryIndex,j=op.skillIndex, original=list(base.skills)[i];
      if (!Number.isInteger(i)||!Number.isInteger(j)||original===undefined) return fail('Original skill is missing.');
      const liveI=i-prior.filter(h=>h.meta.categoryRemoved&&h.meta.categoryIndex<i).length;
      const current=rows[liveI];
      if (typeof original==='string') {
        if (j!==0||clean(original)!==clean(op.original)||clean(current)!==clean(original)) return fail('The original skill has changed.');
        if (op.action==='remove') {rows.splice(liveI,1);meta={categoryRemoved:true,categoryIndex:i};}
        else {if (allSkillNames(rows.filter((_,idx)=>idx!==liveI)).some(n=>skillKey(n)===skillKey(value))) return fail('That skill is already present.');rows[liveI]=value;}
      } else {
        const currentItems=list(current?.items);
        const originalName=skillName(list(original?.items)[j]);
        const liveJ=j-prior.filter(h=>h.meta.skillRemoved&&h.meta.categoryIndex===i&&h.meta.skillIndex<j).length;
        if (!originalName||originalName!==clean(op.original)||skillName(currentItems[liveJ])!==originalName) return fail('The original skill has changed.');
        if (op.action==='remove') {currentItems.splice(liveJ,1);meta={skillRemoved:true,categoryIndex:i,skillIndex:j};}
        else {
          if (allSkillNames(rows.map((c,idx)=>idx===liveI?{...c,items:currentItems.filter((_,jdx)=>jdx!==liveJ)}:c)).some(n=>skillKey(n)===skillKey(value))) return fail('That skill is already present.');
          currentItems[liveJ]=typeof currentItems[liveJ]==='object'?{...currentItems[liveJ],name:value}:value;
        }
        // Keep empty category until the user removes it; original category indexes stay stable.
        rows[liveI]={...current,items:currentItems};
      }
    }
    after=rows;
  } else return fail('Unknown recommendation.');
  if (eq(after,before)) return fail('No change is needed.');
  return {ok:true,data:{...data,[key]:after},session:{...session,dismissed:(session.dismissed||[]).filter(id=>id!==op.id),history:[...history,{id:op.id,key,before,after,meta}]}};
}

export function undoReviewSelection(data,session) {
  const last=session?.history?.at(-1);
  if (!last) return fail('Nothing to undo.');
  if (!eq(data[last.key],last.after)) return fail('The section was edited after applying. Undo manually to preserve those edits.');
  const next={...data};
  if (last.before===undefined) delete next[last.key];else next[last.key]=last.before;
  return {ok:true,data:next,session:{...session,history:session.history.slice(0,-1)}};
}


export function reviewEvidenceTargets(base) {
  if (!base) return [];
  const sections=Array.isArray(base.sections)&&base.sections.length?base.sections:[{key:'experience',title:'Experience'},{key:'projects',title:'Projects'}];
  const keys=new Set();
  return sections.flatMap(s=>{
    const k=s?.key;
    if(!safeKey(k)||keys.has(k)||(!['experience','projects'].includes(k)&&!(s.isCustom&&s.type==='list')))return [];
    keys.add(k);
    return list(base[k]).flatMap((item,i)=>{
      if(!item||typeof item!=='object'||Array.isArray(item))return [];
      const title=clean(item.company||item.name||item.title||item.position);
      return title?[{id:k+':'+i,sectionKey:k,itemIndex:i,label:(s.title||k)+': '+title}]:[];
    });
  });
}
