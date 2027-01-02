import { guestDraft, discardGuest, linkGuestJob } from '../utils/guestTransfer';
import { importedResumeData } from '../utils/importedResume';
import React, { useEffect, useState } from 'react';
import { useResumeStore } from '../store/useResumeStore';
import { useNavigate } from 'react-router-dom';
import { FileText, Plus, Trash2, Loader2, LogOut, FileEdit, Clock, Edit2, Mail } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import api from '../utils/api';
import FeedbackPanel from '../components/FeedbackPanel';

export default function DashboardPage() {
  const { resumes, fetchResumes, isLoading, listError, deleteResume } = useResumeStore();
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [openingId, setOpeningId] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');

  useEffect(() => { fetchResumes(); }, [fetchResumes]);

  const [hasGuest, setHasGuest] = useState(() => Boolean(guestDraft()));
  const [guestMessage, setGuestMessage] = useState('');
  async function importGuest() {
    if (isCreating) return;
    const draft = guestDraft();
    if (!draft) {
      setHasGuest(false);
      setGuestMessage('The guest check expired. Run a new check to continue.');
      return;
    }
    setIsCreating(true);
    setGuestMessage('');
    try {
      const { data } = await api.post('/import/text', { text: draft.text }, { timeout: 120000 });
      if (guestDraft() !== draft || useAuthStore.getState().user !== user) {
        setGuestMessage('The session changed. Nothing was saved.');
        return;
      }
      const saved = await api.post('/resume', {
        title: 'Imported resume', resumeData: importedResumeData(data.resumeData)
      });
      if (useAuthStore.getState().user !== user) return;
      linkGuestJob(saved.data._id, draft.jd);
      if (data.warning) alert(data.warning);
      navigate('/workspace/' + saved.data._id, { state: { quickStart: true } });
    } catch (error) {
      setGuestMessage(error.response?.data?.message || 'Could not confirm import. Check your resumes before retrying.');
    } finally {
      setIsCreating(false);
    }
  }

  const handleCreateNew = async (quickStart=false) => {
    if(isCreating)return;
    try {
      setIsCreating(true);
      const { data } = await api.post('/resume', { title: 'Untitled Resume', resumeData: {} });
      navigate(`/workspace/${data._id}`,{state:{quickStart}});
    } catch (err) {
      console.error(err);
      alert('Failed to create resume.');
      setIsCreating(false);
    }
  };

  const handleOpenResume = async (id) => {
    setOpeningId(id);
    navigate(`/workspace/${id}`);
  };

  const startRenaming = (e, id, currentTitle) => {
    e.stopPropagation();
    setEditingId(id);
    setEditTitle(currentTitle || 'Untitled Resume');
  };

  const handleRenameSubmit = async (id) => {
    if (!editTitle.trim()) { setEditingId(null); return; }
    try {
      await api.put(`/resume/${id}`, { title: editTitle.trim() });
      await fetchResumes();
    } catch (err) {
      console.error('Failed to rename resume', err);
      alert('Failed to rename resume.');
    }
    setEditingId(null);
  };

  const firstName = user?.username?.trim()?.split(' ')[0] || 'there';

  return (
    <div className="min-h-screen bg-[#f5f9ff] text-slate-900 font-sans">
      <header className="h-[70px] bg-white border-b border-blue-100 sticky top-0 z-20">
        <nav className="max-w-6xl mx-auto h-full px-3 sm:px-5 flex items-center justify-between gap-2">
          <button onClick={() => navigate('/')} className="flex items-center gap-2 font-bold tracking-tight text-[20px] text-slate-950">
            <span className="w-8 h-8 rounded-[9px] bg-blue-600 text-white flex items-center justify-center"><FileText size={16} /></span>
            haveResume<span className="text-blue-600">.</span>
          </button>
          <div className="absolute left-1/2 -translate-x-1/2 hidden sm:block text-sm font-semibold text-slate-700">
            Welcome back, <span className="text-blue-600">{firstName}</span>
          </div>
          <div className="flex items-center gap-3 sm:gap-5">
            <div className="w-9 h-9 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-700 text-sm font-bold">{user?.username?.charAt(0).toUpperCase() || 'U'}</div>
            <button onClick={logout} className="p-2 text-slate-400 hover:text-blue-600 transition-colors" title="Log out"><LogOut size={18} /></button>
          </div>
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-5 py-10 lg:py-14">
        <div className="mb-9">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
            <div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-slate-950">Your resumes</h1>
              <p className="mt-2 text-sm text-slate-500">Pick up where you left off or start a new application.</p>
            </div>
            <button onClick={()=>handleCreateNew()} disabled={isCreating} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-60">
              {isCreating ? <Loader2 size={16} className="animate-spin" /> : <Plus size={17} />}
              {isCreating ? 'Creating...' : 'New resume'}
            </button>
          </div>
        </div>

        {hasGuest && (
          <section className="mb-5 rounded-xl border border-cyan-200 bg-cyan-50 p-5 text-sm">
            <h2 className="text-lg font-semibold">Continue your guest check</h2>
            <p className="my-2">Import sends your resume text for processing, which may use Groq,
              and saves a new resume in this account. Your job description stays here until you request AI tailoring.</p>
            <button disabled={isCreating} onClick={importGuest} className="rounded-lg bg-cyan-800 px-4 py-3 font-semibold text-white disabled:opacity-60">
              {isCreating ? 'Working…' : 'Import and save as new'}
            </button>
            <button disabled={isCreating} onClick={() => { discardGuest(); setHasGuest(false); setGuestMessage(''); }} className="px-4 py-3 font-semibold">Discard</button>
          </section>
        )}
        {guestMessage && <p role="alert" className="mb-4 text-sm text-red-800">{guestMessage}</p>}
        <div className="mb-3"><FeedbackPanel source="dashboard" question="How is HaveResume working for you?"/></div>
        {listError&&<div role="alert" className="mb-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800 flex flex-wrap gap-3 items-center">{listError}<button type="button" onClick={fetchResumes} className="rounded-md border border-red-200 px-3 py-2 font-semibold">Retry</button></div>}
        {isLoading && resumes.length === 0 ? (
          <div className="flex justify-center py-24 text-blue-400"><Loader2 size={24} className="animate-spin" /></div>
        ) : resumes.length === 0 && listError ? null : resumes.length === 0 ? (
          <div className="bg-white border border-blue-100 rounded-2xl p-6 sm:p-12 text-center shadow-[0_12px_35px_rgba(37,99,235,0.06)]">
            <div className="w-12 h-12 mx-auto rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4"><FileText size={22} /></div>
            <h2 className="font-semibold text-slate-800">No resumes yet</h2>
            <p className="text-sm text-slate-500 mt-1 mb-5">Create a resume, then import a PDF from your phone or enter your details.</p>
            <button type="button" disabled={isCreating} onClick={()=>handleCreateNew(true)} className="lg:hidden block w-full min-h-12 mb-3 px-3 rounded-lg bg-cyan-700 text-white text-sm font-semibold">Quick Resume from PDF</button>
            <button disabled={isCreating} onClick={()=>handleCreateNew()} className="px-4 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700">Create resume</button>
          </div>
        ) : (
          <div className="bg-white border border-blue-100 rounded-2xl overflow-hidden shadow-[0_12px_35px_rgba(37,99,235,0.06)]">
            <div className="hidden lg:grid grid-cols-[1fr_160px_120px] gap-4 px-5 py-3 bg-[#f8fbff] border-b border-blue-100 text-[11px] font-bold text-slate-400 uppercase tracking-[0.12em]">
              <span>Resume</span><span>Last edited</span><span />
            </div>
            {resumes.map((resume, index) => {
              const isOpening = openingId === resume._id;
              const isEditingTitle = editingId === resume._id;
              return (
                <div key={resume._id} className={`grid grid-cols-1 lg:grid-cols-[1fr_160px_120px] gap-3 sm:gap-4 items-center px-5 py-4 ${index > 0 ? 'border-t border-blue-50' : ''} hover:bg-blue-50/30 transition-colors`}>
                  <div className="min-w-0 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg border border-blue-100 bg-blue-50 flex items-center justify-center text-blue-600 shrink-0"><FileText size={18} /></div>
                    <div className="min-w-0">
                      {isEditingTitle ? (
                        <input autoFocus value={editTitle} onChange={(e) => setEditTitle(e.target.value)} onBlur={() => handleRenameSubmit(resume._id)} onKeyDown={(e) => e.key === 'Enter' && handleRenameSubmit(resume._id)} className="w-full max-w-sm h-9 px-2 border border-blue-300 rounded-lg outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 text-sm" />
                      ) : (
                        <button onClick={(e) => startRenaming(e, resume._id, resume.title)} className="flex items-center gap-2 max-w-full text-left group/title">
                          <span className="font-semibold text-sm text-slate-800 truncate">{resume.title || 'Untitled Resume'}</span>
                          <Edit2 size={13} className="text-slate-300 group-hover/title:text-blue-600 shrink-0" />
                        </button>
                      )}
                      <p className="sm:hidden mt-1 flex items-center gap-1.5 text-xs text-slate-400"><Clock size={11} /> {new Date(resume.updatedAt).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <div className="hidden lg:flex items-center gap-1.5 text-xs text-slate-500"><Clock size={13} /> {new Date(resume.updatedAt).toLocaleDateString()}</div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button type="button" disabled={openingId!==null} className="lg:hidden flex-1 min-h-11 rounded-lg text-sm font-semibold bg-cyan-700 text-white disabled:opacity-60" onClick={()=>{setOpeningId(resume._id);navigate('/workspace/'+resume._id,{state:{quickStart:true}})}}>Quick Resume</button>
                    <button onClick={() => handleOpenResume(resume._id)} disabled={openingId !== null} className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60">
                      {isOpening ? <Loader2 size={14} className="animate-spin" /> : <FileEdit size={14} />}{isOpening ? 'Opening' : 'Open'}
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); deleteResume(resume._id); }} className="p-3 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Delete resume"><Trash2 size={15} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
