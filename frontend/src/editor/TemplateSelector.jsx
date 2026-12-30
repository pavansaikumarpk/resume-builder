import React from 'react';
import { createPortal } from 'react-dom';
import { useResumeStore } from '../store/useResumeStore';
import { Check, LayoutTemplate, X } from 'lucide-react';
import './templateMotion.css';

const TEMPLATES = [
  { id: 'jakes-resume', name: 'Clean Classic (Tech)', preview: '/jake-preview.webp' },
  { id: 'harvard-ats', name: 'Elite Suite (Harvard ATS)', preview: '/classic-preview.webp' },
  { id: 'latex-classic', name: 'Academic (LaTeX)', preview: '/academic-preview.webp' }
];

export const TemplateSelector = ({ isOpen, onClose }) => {
  const template = useResumeStore(s => s.activeResume?.templateName);
  const updateTemplateName = useResumeStore(s => s.updateTemplateName);

  if (!isOpen) return null;
  const activeTemplate = template || 'jakes-resume';

  // Autocloses the modal 350ms after selection for a premium feel
  const handleSelect = (id) => {
    updateTemplateName(id);
    setTimeout(() => {
      onClose();
    }, 350);
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
      <div
        onClick={onClose}
        className="template-shade absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
      />

      <div
        className="template-sheet relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
      >
        <header className="px-4 sm:px-8 py-4 sm:py-6 border-b border-slate-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <LayoutTemplate size={20} strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-800 tracking-tight">Select Blueprint</h2>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mt-0.5">Optimized for ATS systems</p>
            </div>
          </div>
          <button type="button" aria-label="Close templates" onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors">
            <X size={24} />
          </button>
        </header>

        <div className="p-4 sm:p-8 overflow-y-auto custom-scrollbar bg-[#fafafa]">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {TEMPLATES.map((tpl) => {
              const isActive = activeTemplate === tpl.id;
              return (
                <button type="button" aria-pressed={isActive}
                  key={tpl.id}
                  onClick={() => handleSelect(tpl.id)}
                  className={`group relative cursor-pointer rounded-2xl transition-all duration-300 ${
                    isActive ? 'ring-4 ring-sky-500 ring-offset-4 shadow-xl scale-[1.02]' : 'hover:shadow-xl hover:-translate-y-1'
                  }`}
                >
                  <div className="aspect-[1/1.4] w-full rounded-2xl overflow-hidden border border-slate-200 bg-white relative">
                    <img
                      src={tpl.preview} loading="lazy" decoding="async"
                      alt={tpl.name}
                      className={`w-full h-full object-cover transition-all duration-500 ${isActive ? 'opacity-100' : 'opacity-80 group-hover:opacity-100 scale-105 group-hover:scale-100'}`}
                    />
                    {isActive && (
                      <div className="absolute top-4 right-4 h-8 w-8 bg-sky-500 text-white rounded-full flex items-center justify-center shadow-lg">
                        <Check size={18} strokeWidth={3} />
                      </div>
                    )}
                  </div>
                  <div className="mt-4 text-center">
                    <span className={`text-sm font-bold transition-colors ${isActive ? 'text-sky-600' : 'text-slate-700 group-hover:text-slate-900'}`}>
                      {tpl.name}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
