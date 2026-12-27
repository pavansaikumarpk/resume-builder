import {checkpoint, forgetDraft, readDraft, clearDrafts} from '../utils/draftRecovery.js';
import { create } from 'zustand';
import api from '../utils/api';
import { applyReviewSelection, undoReviewSelection } from '../utils/reviewSession.js';
import { validateRecommendations } from '../utils/recommendationResult.js';
import {reportEvent} from '../utils/telemetry.js';
import { v4 as uuidv4 } from 'uuid';

clearDrafts(true);
const resumeSaveOperations = new Map();
let activeResumeRequestSequence = 0;
let publicResumeRequestSequence = 0;

const flushResumeSave = async (resumeId, get, set) => {
  const operation = resumeSaveOperations.get(resumeId);
  if (!operation || operation.inFlight || !operation.dirty) return;

  operation.inFlight = true;
  operation.timer = null;
  const savingVersion = operation.version;
  const payload = operation.payload;
  operation.dirty = false;

  try {
    await api.put(`/resume/${resumeId}`, payload);
    if (operation.version !== savingVersion) {
      operation.dirty = true;
    } else {
      forgetDraft(operation.ticket);
      operation.failed=false;
      if ((get().activeResume?._id || get().activeResume?.id) === resumeId)set({isSaving:false,saveError:null});
    }
  } catch (error) {
    console.error('Autosave failed:', error);
    if (operation.version !== savingVersion) {
      operation.dirty = true;
    } else {
      operation.failed=true;
      if ((get().activeResume?._id || get().activeResume?.id) === resumeId)set({isSaving:false,saveError:operation.ticket ? 'Could not save. A backup is on this device.' : 'Could not save or back up your edits. Keep this tab open and retry.'});
    }
  } finally {
    operation.inFlight = false;
    if (operation.dirty) {
      operation.timer = setTimeout(() => flushResumeSave(resumeId, get, set), 0);
    }else if(!operation.failed&&!operation.readers){resumeSaveOperations.delete(resumeId);}
  }
};


export const useResumeStore = create((set, get) => ({
  resumes: [],
  listError: null,
  activeResume: null,
  publicResume: null,
  isLoading: false,
  isSaving: false,
  saveError: null,
  loadError: null,
  isTailoring: false,
  isImporting: false,
  generatedBullets: null,
  reviewSession: null,
  reviewError: null,
  tailoredCopy: null,
  targetJD: '',
  setTargetJD: (targetJD) => set({targetJD}),
  documentStyle: { 
    fontFamily: 'Times-Roman', // Default to Classic Serif to match LaTeX
    fontSize: 10,             // Default to 10pt to match Overleaf density
    lineSpacing: 'tight', 
    margins: 'standard' 
  },
  generatedCoverLetter: null,
  isGeneratingLetter: false,

  updateDocumentStyle: (newStyle) => {
    set((state) => ({ 
      documentStyle: { ...state.documentStyle, ...newStyle },
      isSaving: true 
    }));
    get().triggerSave();
  },

  updateTemplateName: (newTemplateId) => {
    set((state) => ({
      activeResume: {
        ...state.activeResume,
        templateName: newTemplateId
      },
      isSaving: true
    }));
    get().triggerSave();
  },

  importResumeFromPdf: async (file) => {
    if (get().isImporting || !get().activeResume) return;
    const sourceResume = get().activeResume;
    set({ isImporting: true });
    try {
      const formData = new FormData();
      formData.append('resumeFile', file);
      const { data } = await api.post('/import', formData, {
        timeout:120000,
        // Browser sets the multipart boundary for FormData automatically.
      });
      if (!data.resumeData) throw new Error('The PDF importer returned no resume data.');
      const imported = data.resumeData;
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
      const freshResumeData = {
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
      if (get().activeResume?._id !== sourceResume._id || get().activeResume?.resumeData !== sourceResume.resumeData) {
        alert('The resume changed while importing. Reopen the intended resume and try again.');
        return;
      }
      get().updateResumeData(freshResumeData);
      if (data.warning) alert(data.warning);
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to import resume. Please check the file and try again.');
    } finally {
      set({ isImporting: false });
    }
  },

  fetchResumes: async () => {
    set({ isLoading: true,listError:null });
    try {
      const { data } = await api.get('/resume');
      set({ resumes: data, isLoading: false });
    } catch (err) { set({isLoading:false,listError:'Could not load your resumes. Check your connection and retry.'}); }
  },

  fetchActiveResume: async (id) => {
    const requestSequence = ++activeResumeRequestSequence;
    if (!id) {
      set({ activeResume: null, isLoading: false, loadError: 'A resume ID is required.' });
      return false;
    }

    set({ activeResume: null, generatedBullets: null, reviewSession: null, reviewError: null, tailoredCopy: null, targetJD: '', generatedCoverLetter: null, isLoading: true, isSaving: false, saveError: null, loadError: null });
    const trackedSave=resumeSaveOperations.get(id);
    if(trackedSave)trackedSave.readers=(trackedSave.readers||0)+1;
    try {
      const { data } = await api.get(`/resume/${id}`);
      if (requestSequence !== activeResumeRequestSequence) return false;

      const pendingSave=resumeSaveOperations.get(id);
      const localPayload=pendingSave&&(pendingSave.dirty||pendingSave.inFlight||pendingSave.failed||pendingSave===trackedSave)?pendingSave.payload:null;
      const draft = !localPayload && readDraft(id);
      let recovered = null;
      if (draft) {
        const when = new Date(draft.savedAt).toLocaleString();
        if (window.confirm('Restore unsaved edits from ' + when + '? You can review them before retrying the save. Cancel discards the local draft and loads the server copy.')) {
          recovered = draft.payload;
        } else {
          forgetDraft(draft.ticket);
        }
      }
      const effective=recovered ? {...data, ...recovered} : localPayload?{...data,...localPayload}:data;
      const normalizedResume = {
        ...effective,
        resumeData: effective.resumeData && typeof effective.resumeData === 'object' ? effective.resumeData : {}
      };

      if (!Array.isArray(normalizedResume.resumeData.sections) || normalizedResume.resumeData.sections.length === 0) {
        normalizedResume.resumeData.sections = [
          { key: 'personalDetails', title: 'Personal Details', isCustom: false },
          { key: 'summary', title: 'Professional Summary', isCustom: false },
          { key: 'experience', title: 'Experience', isCustom: false },
          { key: 'education', title: 'Education', isCustom: false },
          { key: 'projects', title: 'Projects', isCustom: false },
          { key: 'skills', title: 'Skills', isCustom: false }
        ];
      }

      set({
        activeResume: normalizedResume,
        documentStyle: {
          fontFamily: 'Times-Roman',
          fontSize: 10,
          lineSpacing: 'tight',
          margins: 'standard',
          ...(effective.documentStyle || {})
        },
        isLoading: false,
        isSaving:!!(pendingSave&&(pendingSave.dirty||pendingSave.inFlight)),
        saveError:recovered ? 'Recovered edits on this device. Retry save to sync them.' : pendingSave?.failed&&!pendingSave.dirty&&!pendingSave.inFlight?'Could not save your latest changes. Retry save.':null,
        loadError: null
      });
      return true;
    } catch (err) {
      if (requestSequence === activeResumeRequestSequence) {
        set({
          activeResume: null,
          isLoading: false,
          loadError: err.response?.data?.message || 'Could not load this resume. Please return to your dashboard and try again.'
        });
      }
      return false;
    }finally{
      if(trackedSave){trackedSave.readers--;if(!trackedSave.readers&&!trackedSave.failed&&!trackedSave.dirty&&!trackedSave.inFlight&&resumeSaveOperations.get(id)===trackedSave)resumeSaveOperations.delete(id);}
    }
  },

  fetchPublicResume: async (slug) => {
    const requestSequence = ++publicResumeRequestSequence;
    set({ publicResume: null, isLoading: true });
    try {
      const { data } = await api.get(`/resume/public/${encodeURIComponent(slug)}`);
      if (requestSequence === publicResumeRequestSequence) {
        set({ publicResume: data, isLoading: false });
      }
    } catch (err) {
      if (requestSequence === publicResumeRequestSequence) {
        set({ publicResume: null, isLoading: false });
      }
    }
  },

  sharingId: null,
  shareError: null,
  toggleResumeVisibility: async (id, currentStatus) => {
    if (get().sharingId || get().activeResume?._id !== id) return;
    const target = !currentStatus;
    set({ sharingId: id, shareError: null });
    try {
      const { data } = await api.put(`/resume/${id}`, { isPublic: target });
      if (data?._id !== id || data.isPublic !== target) throw Error('Unconfirmed visibility');
      const visibility = { isPublic: target, ...(data.slug ? {slug:data.slug} : {}) };
      set(state => ({
        resumes: state.resumes.map(r => r._id === id ? {...r, ...visibility} : r),
        activeResume: state.activeResume?._id === id
          ? {...state.activeResume, ...visibility} : state.activeResume
      }));
      return target;
    } catch {
      set({ shareError: { id, message: target
        ? 'Could not confirm publishing. Check your connection and retry.'
        : 'Could not confirm unpublishing. Your link may still be public. Retry now.' } });
      return currentStatus;
    } finally {
      set({ sharingId: null });
    }
  },

  deleteResume: async (id) => {
    if (!window.confirm("Are you sure you want to delete this resume?")) return;
    try {
      await api.delete(`/resume/${id}`);
      clearTimeout(resumeSaveOperations.get(id)?.timer);
      resumeSaveOperations.delete(id);
      forgetDraft(readDraft(id)?.ticket);
      set((state) => ({
        resumes: state.resumes.filter((resume) => (resume._id || resume.id) !== id),
        activeResume: (state.activeResume?._id || state.activeResume?.id) === id ? null : state.activeResume
      }));
    } catch (err) {
      alert("Failed to delete resume.");
    }
  },

  updateResumeData: (newData) => {
    if (!get().activeResume) return;
    set((state) => ({
      activeResume: { ...state.activeResume, resumeData: newData },
      isSaving: true,
      saveError: null
    }));
    get().triggerSave();
  },

  renameSection: (key, newTitle) => {
    set((state) => {
      const sections = state.activeResume.resumeData.sections.map(sec => sec.key === key ? { ...sec, title: newTitle } : sec);
      return { activeResume: { ...state.activeResume, resumeData: { ...state.activeResume.resumeData, sections } }, isSaving: true };
    });
    get().triggerSave();
  },

  moveSectionUp: (index) => {
    if (index === 0) return;
    set((state) => {
      const sections = [...state.activeResume.resumeData.sections];
      const temp = sections[index - 1]; sections[index - 1] = sections[index]; sections[index] = temp;
      return { activeResume: { ...state.activeResume, resumeData: { ...state.activeResume.resumeData, sections } }, isSaving: true };
    });
    get().triggerSave();
  },

  moveSectionDown: (index) => {
    set((state) => {
      const sections = [...state.activeResume.resumeData.sections];
      if (index === sections.length - 1) return state;
      const temp = sections[index + 1]; sections[index + 1] = sections[index]; sections[index] = temp;
      return { activeResume: { ...state.activeResume, resumeData: { ...state.activeResume.resumeData, sections } }, isSaving: true };
    });
    get().triggerSave();
  },

  addCustomSection: (sectionDef) => {
    set((state) => {
      const sections = [...state.activeResume.resumeData.sections, sectionDef];
      const initialData = sectionDef.type === 'text' ? '' : [];
      return { 
        activeResume: { 
            ...state.activeResume, 
            resumeData: { 
                ...state.activeResume.resumeData, 
                sections,
                [sectionDef.key]: initialData 
            } 
        }, 
        isSaving: true 
      };
    });
    get().triggerSave();
  },

  removeSection: (key) => {
    const { activeResume } = get();
    const data = activeResume?.resumeData;
    if (!data?.sections?.some(section => section.key === key && section.isCustom)) return;
    const resumeData = { ...data, sections: data.sections.filter(section => section.key !== key) };
    delete resumeData[key];
    set({ activeResume: { ...activeResume, resumeData }, isSaving: true,
      reviewSession: null, generatedBullets: null, tailoredCopy: null });
    get().triggerSave();
  },

  flushPendingSave: () => {
    const resumeId=get().activeResume?._id||get().activeResume?.id;
    const operation=resumeSaveOperations.get(resumeId);
    if(operation?.dirty&&!operation.inFlight){if(operation.timer)clearTimeout(operation.timer);void flushResumeSave(resumeId,get,set);}
  },
  retrySave: () => {
    if(!get().activeResume||get().isSaving)return;
    set({isSaving:true,saveError:null});get().triggerSave();
  },

  triggerSave: () => {
    const { activeResume, documentStyle } = get();
    const resumeId = activeResume?._id || activeResume?.id;
    if (!resumeId) return;

    let operation = resumeSaveOperations.get(resumeId);
    if (!operation) {
      operation = { timer: null, inFlight: false, dirty: false, version: 0, payload: null };
      resumeSaveOperations.set(resumeId, operation);
    }

    operation.version += 1;
    operation.failed=false;
    operation.dirty = true;
    operation.payload = { resumeData: activeResume.resumeData, templateName: activeResume.templateName, title: activeResume.title, documentStyle: { ...documentStyle } };
    operation.ticket = checkpoint(resumeId, operation.payload);
    if (operation.timer) clearTimeout(operation.timer);
    operation.timer = setTimeout(() => flushResumeSave(resumeId, get, set), 1500);
  },
  organizeSkillsAi: async (jdText) => {
    const { activeResume, updateResumeData } = get();
    const currentSkills = activeResume?.resumeData?.skills || [];
    if (!currentSkills.length || get().isTailoring) return;

    set({ isTailoring: true }); 
    try {
      const { data } = await api.post('/ai/organize-skills', { 
          skills: currentSkills, 
          jobDescription: jdText || "" 
      },{timeout:70000});
      
      const latestResume = get().activeResume;
      if (data.success && data.skills && latestResume?._id === activeResume?._id && latestResume?.resumeData?.skills === currentSkills) {
        updateResumeData({ ...latestResume.resumeData, skills: data.skills });
      }
    } catch (err) {
      alert("Failed to organize skills. Check backend connection.");
    } finally {
      set({ isTailoring: false });
    }
  },

  // The AI only reviews; users decide which recommendations to apply.
  generateRecommendations: async (jdText) => {
    const {activeResume}=get();
    if(!activeResume?.resumeData||get().isTailoring||get().isImporting)return false;
    const jd=String(jdText||'').trim();
    if(jd.length<20||jd.length>30000){set({reviewError:'Paste a job description between 20 and 30,000 characters.'});return false;}
    const sequence=activeResumeRequestSequence,sourceId=activeResume._id,sourceData=activeResume.resumeData;
    const snapshot=JSON.parse(JSON.stringify(sourceData));
    set({isTailoring:true,reviewError:null,generatedBullets:null,reviewSession:null,targetJD:jd});
    try{
      const {data}=await api.post('/ai/tailor-resume',{resumeData:snapshot,jobDescription:jd,mode:'recommendations'},{timeout:85000});
      if(sequence!==activeResumeRequestSequence||get().activeResume?._id!==sourceId||get().activeResume?.resumeData!==sourceData)throw Error('Your resume changed during analysis. Review the latest version again.');
      let result;
      try{result=validateRecommendations(snapshot,data);}catch(error){reportEvent('tailor_validation_error','client_error');throw error;}
      set({generatedBullets:result,reviewSession:{resumeId:sourceId,base:snapshot,version:2,history:[],dismissed:[]}});
      return true;
    }catch(err){
      if(sequence===activeResumeRequestSequence&&get().activeResume?._id===sourceId)set({reviewError:err.response?.data?.error||err.response?.data?.message||err.message||'Review failed. Your resume is unchanged.'});
      return false;
    }finally{set({isTailoring:false});}
  },

  generateCoverLetter: async (jdText) => {
    const { activeResume } = get();
    set({ isGeneratingLetter: true });
    try {
      const { data } = await api.post('/ai/cover-letter', { resumeData: activeResume.resumeData, jobDescription: jdText });
      set({ generatedCoverLetter: data.coverLetter });
    } catch (err) {
       alert("Failed to generate cover letter.");
    }
    finally { set({ isGeneratingLetter: false }); }
  },

  clearGeneratedBullets: () => set({ generatedBullets: null, reviewSession:null, reviewError:null }),
  applyReviewChange: (op) => {
    const {activeResume,reviewSession,updateResumeData}=get();
    if (!reviewSession || activeResume?._id!==reviewSession.resumeId) return {ok:false,message:'Review the current resume first.'};
    const source=get().generatedBullets?.items?.find(p=>p.id===op.id);
    if(!source)return {ok:false,message:'This recommendation is no longer available.'};
    if(source.options.length&&(!Number.isInteger(op.optionIndex)||!source.options[op.optionIndex]))return {ok:false,message:'Select a valid recommendation first.'};
    const result=applyReviewSelection(activeResume.resumeData,reviewSession,{...source,value:op.value,optionIndex:op.optionIndex,confirmed:op.confirmed,newId:uuidv4(),newCategoryId:uuidv4()});
    if (result.ok) {updateResumeData(result.data);set({reviewSession:result.session});reportEvent('recommendation_applied');}
    return result;
  },
  toggleReviewDismissed: (id) => {
    const session=get().reviewSession;
    if(!session||session.history.some(h=>h.id===id)) return;
    const dismissed=session.dismissed||[];
    if(!dismissed.includes(id))reportEvent('recommendation_skipped');
    set({reviewSession:{...session,dismissed:dismissed.includes(id)?dismissed.filter(x=>x!==id):[...dismissed,id]}});
  },
  undoReviewChange: () => {
    const {activeResume,reviewSession,updateResumeData}=get();
    if (!reviewSession || activeResume?._id!==reviewSession.resumeId) return {ok:false,message:'Review the current resume first.'};
    const result=undoReviewSelection(activeResume.resumeData,reviewSession);
    if (result.ok) {updateResumeData(result.data);set({reviewSession:result.session});}
    return result;
  },
  clearCoverLetter: () => set({ generatedCoverLetter: null }),

  addSkillCategory: (categoryName) => {
    const { activeResume, updateResumeData } = get();
    const currentSkills = activeResume.resumeData.skills || [];
    updateResumeData({ ...activeResume.resumeData, skills: [...currentSkills, { id: uuidv4(), category: categoryName, items: [] }] });
  },

  addSkillToCategory: (categoryId, skillName, categoryName) => {
    const { activeResume, updateResumeData } = get();
    if (!activeResume || !skillName?.trim()) return;
    const currentSkills = activeResume.resumeData.skills || [];
    const normalizedName = skillName.trim();
    const categoryIndex = currentSkills.findIndex((category) =>
      (categoryId && category.id === categoryId) ||
      (categoryName && category.category?.trim().toLowerCase() === categoryName.trim().toLowerCase())
    );
    const updatedSkills = currentSkills.map((category) => ({
      ...category,
      items: Array.isArray(category.items) ? [...category.items] : []
    }));
    if (categoryIndex >= 0) {
      const target = updatedSkills[categoryIndex];
      const exists = target.items.some((item) =>
        (typeof item === 'string' ? item : item?.name)?.trim().toLowerCase() === normalizedName.toLowerCase()
      );
      if (!exists) target.items.push({ id: uuidv4(), name: normalizedName });
    } else {
      if (!categoryName?.trim()) return;
      updatedSkills.push({ id: uuidv4(), category: categoryName.trim(), items: [{ id: uuidv4(), name: normalizedName }] });
    }
    updateResumeData({ ...activeResume.resumeData, skills: updatedSkills });
  },


  applySkillReviewDecision: (categoryIndex, skillIndex, expectedName, action, replacement = '') => {
    const { activeResume, updateResumeData } = get();
    const skills = activeResume?.resumeData?.skills;
    if (!Array.isArray(skills) || !Number.isInteger(categoryIndex) || !Number.isInteger(skillIndex)) return false;
    if (!['modify', 'remove'].includes(action)) return false;

    const nextSkills = [...skills];
    const category = nextSkills[categoryIndex];
    if (typeof category === 'string') {
      if (skillIndex !== 0 || category.trim() !== String(expectedName || '').trim()) return false;
      if (action === 'remove') {
        nextSkills.splice(categoryIndex, 1);
      } else {
        if (!String(replacement || '').trim()) return false;
        nextSkills[categoryIndex] = { category: 'General', items: [{ name: replacement.trim() }] };
      }
    } else {
      if (!category || !Array.isArray(category.items)) return false;
      const nextItems = [...category.items];
      const current = nextItems[skillIndex];
      const currentName = typeof current === 'string' ? current.trim() : String(current?.name || '').trim();
      if (currentName !== String(expectedName || '').trim()) return false;
      if (action === 'remove') {
        nextItems.splice(skillIndex, 1);
      } else {
        if (!String(replacement || '').trim()) return false;
        nextItems[skillIndex] = current && typeof current === 'object'
          ? { ...current, name: replacement.trim() }
          : replacement.trim();
      }
      if (nextItems.length === 0) nextSkills.splice(categoryIndex, 1);
      else nextSkills[categoryIndex] = { ...category, items: nextItems };
    }

    updateResumeData({ ...activeResume.resumeData, skills: nextSkills });
    return true;
  },

  removeSkillFromResume: (skillToRemove) => {
    const { activeResume, updateResumeData } = get();
    const currentSkills = activeResume.resumeData.skills || [];
    
    const updatedSkills = currentSkills.map(cat => ({
      ...cat,
      items: (cat.items || []).filter(skill => {
        const skillName = typeof skill === 'string' ? skill : skill.name;
        return skillName?.toLowerCase() !== skillToRemove?.toLowerCase();
      })
    })).filter(cat => cat.items.length > 0 || cat.category);

    updateResumeData({ ...activeResume.resumeData, skills: updatedSkills });
  },

  removeSkillFromCategory: (categoryId, skillId, categoryName, skillName) => {
    const { activeResume, updateResumeData } = get();
    if (!activeResume) return;
    const currentSkills = activeResume.resumeData.skills || [];
    const updatedSkills = currentSkills
      .map((category) => {
        const matchesCategory =
          (categoryId && category.id === categoryId) ||
          (categoryName && category.category?.trim().toLowerCase() === categoryName.trim().toLowerCase());
        if (!matchesCategory) return category;
        return {
          ...category,
          items: (category.items || []).filter((item) => {
            if (typeof item === 'string') {
              return item.trim().toLowerCase() !== (skillName || '').trim().toLowerCase();
            }
            if (skillId && item?.id === skillId) return false;
            return (item?.name || '').trim().toLowerCase() !== (skillName || '').trim().toLowerCase();
          })
        };
      })
      .filter((category) => Array.isArray(category.items) && category.items.length > 0);
    updateResumeData({ ...activeResume.resumeData, skills: updatedSkills });
  },

  mergeAiSkills: (aiSkillsAddArray) => {
    const { activeResume, updateResumeData } = get();
    if (!aiSkillsAddArray || !Array.isArray(aiSkillsAddArray)) return;
    
    let currentSkills = [...(activeResume.resumeData.skills || [])];

    aiSkillsAddArray.forEach(aiCat => {
      const existingCatIndex = currentSkills.findIndex(
        c => c.category?.toLowerCase() === aiCat.category?.toLowerCase()
      );
      
      const newItemsWithIds = aiCat.items.map(name => ({ id: uuidv4(), name }));

      if (existingCatIndex >= 0) {
        currentSkills[existingCatIndex].items.push(...newItemsWithIds);
      } else {
        currentSkills.push({
          id: uuidv4(),
          category: aiCat.category,
          items: newItemsWithIds
        });
      }
    });

    updateResumeData({ ...activeResume.resumeData, skills: currentSkills });
  },

  applyTailoredBullet: (sectionKey, itemIndex, bulletIndex, expectedOriginal, replacement) => {
    const { activeResume, updateResumeData } = get();
    if (!activeResume?.resumeData || !sectionKey || !Number.isInteger(itemIndex) || !Number.isInteger(bulletIndex) || !String(replacement || '').trim()) return false;
    const currentItems = activeResume.resumeData[sectionKey];
    if (!Array.isArray(currentItems) || !currentItems[itemIndex]) return false;
    const section = (activeResume.resumeData.sections || []).find((entry) => entry.key === sectionKey);
    const expected = String(expectedOriginal || '').trim();

    if (section?.type === 'bullets') {
      const point = currentItems[itemIndex];
      const currentText = typeof point === 'string' ? point.trim() : String(point?.text ?? point?.description ?? point?.content ?? '').trim();
      if (currentText !== expected) return false;
      const updatedItems = [...currentItems];
      if (point && typeof point === 'object' && !Array.isArray(point)) {
        const textField = ['text', 'description', 'content'].find((key) => typeof point[key] === 'string') || 'text';
        updatedItems[itemIndex] = { ...point, [textField]: replacement.trim() };
      } else {
        updatedItems[itemIndex] = replacement.trim();
      }
      updateResumeData({ ...activeResume.resumeData, [sectionKey]: updatedItems });
      return true;
    }

    const targetItem = currentItems[itemIndex];
    const field = targetItem.description !== undefined ? 'description' : (targetItem.bulletPoints !== undefined ? 'bulletPoints' : 'text');
    const currentValue = targetItem[field];
    const isArray = Array.isArray(currentValue);
    const bulletList = isArray ? [...currentValue] : String(currentValue || '').split('\n');
    const readText = (bullet) => typeof bullet === 'string' ? bullet.trim() : String(bullet?.text ?? bullet?.description ?? bullet?.content ?? bullet?.name ?? '').trim();
    let targetIndex = bulletIndex;
    if (readText(bulletList[targetIndex]) !== expected) {
      const matches = bulletList.map((bullet, index) => readText(bullet) === expected ? index : -1).filter((index) => index >= 0);
      if (matches.length !== 1) return false;
      targetIndex = matches[0];
    }
    const currentBullet = bulletList[targetIndex];
    if (currentBullet && typeof currentBullet === 'object' && !Array.isArray(currentBullet)) {
      const textField = ['text', 'description', 'content', 'name'].find((key) => typeof currentBullet[key] === 'string') || 'text';
      bulletList[targetIndex] = { ...currentBullet, [textField]: replacement.trim() };
    } else {
      bulletList[targetIndex] = replacement.trim();
    }
    const updatedItems = [...currentItems];
    updatedItems[itemIndex] = { ...targetItem, [field]: isArray ? bulletList : bulletList.join('\n') };
    updateResumeData({ ...activeResume.resumeData, [sectionKey]: updatedItems });
    return true;
  },

  removeTailoredBullet: (sectionKey, itemIndex, bulletIndex, expectedOriginal) => {
    const { activeResume, updateResumeData } = get();
    if (!activeResume?.resumeData || !sectionKey || !Number.isInteger(itemIndex)) return false;
    const currentItems = activeResume.resumeData[sectionKey];
    if (!Array.isArray(currentItems) || !currentItems[itemIndex]) return false;

    const section = (activeResume.resumeData.sections || []).find((entry) => entry.key === sectionKey);
    if (section?.type === 'bullets') {
      const point = currentItems[itemIndex];
      const currentText = typeof point === 'string' ? point : String(point?.text ?? point?.description ?? point?.content ?? '');
      if (currentText.trim() !== String(expectedOriginal || '').trim()) return false;
      const updatedItems = [...currentItems];
      updatedItems.splice(itemIndex, 1);
      updateResumeData({ ...activeResume.resumeData, [sectionKey]: updatedItems });
      return true;
    }

    if (!Number.isInteger(bulletIndex)) return false;
    const targetItem = currentItems[itemIndex];
    const field = targetItem.description !== undefined ? 'description' : (targetItem.bulletPoints !== undefined ? 'bulletPoints' : 'text');
    const currentValue = targetItem[field];
    const isArray = Array.isArray(currentValue);
    const bulletList = isArray ? [...currentValue] : String(currentValue || '').split('\n');
    const readText = (bullet) => typeof bullet === 'string' ? bullet.trim() : String(bullet?.text ?? bullet?.description ?? bullet?.content ?? bullet?.name ?? '').trim();
    let targetIndex = bulletIndex;
    if (readText(bulletList[targetIndex]) !== String(expectedOriginal || '').trim()) {
      const matches = bulletList.map((bullet, index) => readText(bullet) === String(expectedOriginal || '').trim() ? index : -1).filter((index) => index >= 0);
      if (matches.length !== 1) return false;
      targetIndex = matches[0];
    }
    bulletList.splice(targetIndex, 1);
    const updatedItems = [...currentItems];
    updatedItems[itemIndex] = { ...targetItem, [field]: isArray ? bulletList : bulletList.join('\n') };
    updateResumeData({ ...activeResume.resumeData, [sectionKey]: updatedItems });
    return true;
  },

  addTailoredBullet: (sectionKey, itemIndex, text) => {
    const { activeResume, updateResumeData } = get();
    if (!activeResume?.resumeData || !sectionKey || !text?.trim()) return false;
    const currentItems = activeResume.resumeData[sectionKey];
    if (!Array.isArray(currentItems)) return false;
    const section = (activeResume.resumeData.sections || []).find((entry) => entry.key === sectionKey);

    if (section?.type === 'bullets') {
      const exists = currentItems.some((point) => {
        const value = typeof point === 'string' ? point : (point?.text ?? point?.description ?? point?.content);
        return String(value || '').trim().toLowerCase() === text.trim().toLowerCase();
      });
      if (exists) return false;
      const updatedItems = [...currentItems, { date: '', text: text.trim() }];
      updateResumeData({ ...activeResume.resumeData, [sectionKey]: updatedItems });
      return true;
    }

    const targetItem = currentItems[itemIndex];
    if (!targetItem) return false;
    const field = targetItem.description !== undefined ? 'description' : (targetItem.bulletPoints !== undefined ? 'bulletPoints' : 'text');
    const currentValue = targetItem[field];
    const isArray = Array.isArray(currentValue);
    const bulletList = isArray ? [...currentValue] : String(currentValue || '').split('\n').filter(Boolean);
    const readText = (bullet) => typeof bullet === 'string' ? bullet.trim() : String(bullet?.text ?? bullet?.description ?? bullet?.content ?? bullet?.name ?? '').trim();
    if (bulletList.some((bullet) => readText(bullet).toLowerCase() === text.trim().toLowerCase())) return false;
    bulletList.push(text.trim());
    const updatedItems = [...currentItems];
    updatedItems[itemIndex] = { ...targetItem, [field]: isArray ? bulletList : bulletList.join('\n') };
    updateResumeData({ ...activeResume.resumeData, [sectionKey]: updatedItems });
    return true;
  },

  appendBulletToResume: (sectionKey, targetIdentifier, newBullet) => {
    const { activeResume, updateResumeData } = get();
    
    const newData = JSON.parse(JSON.stringify(activeResume.resumeData)); 
    const targetSection = sectionKey || 'experience';
    
    if (newData[targetSection] && Array.isArray(newData[targetSection])) {
      let matched = false;

      newData[targetSection] = newData[targetSection].map(item => {
        const currentTitle = (item.company || item.name || item.title || item.institution || '').toLowerCase();
        const targetTitle = (targetIdentifier || '').toLowerCase();
        
        if (
          item.id === targetIdentifier || 
          currentTitle === targetTitle ||
          (currentTitle && targetTitle && (currentTitle.includes(targetTitle) || targetTitle.includes(currentTitle)))
        ) {
          matched = true;
          const bulletField = item.description !== undefined ? 'description' : 'bulletPoints';
          
          const currentDesc = Array.isArray(item[bulletField]) ? item[bulletField] : (item[bulletField] ? String(item[bulletField]).split('\n') : []);
          
          if (!currentDesc.includes(newBullet)) {
            item[bulletField] = [...currentDesc, newBullet];
          }
        }
        return item;
      });

      if (!matched && newData[targetSection].length > 0) {
        const bulletField = newData[targetSection][0].description !== undefined ? 'description' : 'bulletPoints';
        const currentDesc = Array.isArray(newData[targetSection][0][bulletField]) ? newData[targetSection][0][bulletField] : [];
        
        if (!currentDesc.includes(newBullet)) {
          newData[targetSection][0][bulletField] = [...currentDesc, newBullet];
        }
      }
    }
    
    updateResumeData(newData);
  }
}));