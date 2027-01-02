import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { X, Download, Copy, Zap, Loader2 } from 'lucide-react';
import './phone.css';
import { PhoneExport } from './PhoneExport';
import { useCompactViewport } from '../utils/useCompactViewport';
import api from '../utils/api';

import { assembleQuick, quickPlan, quickTitle } from '../utils/quickResume';
import { PdfPreview, useDocumentBlob } from './PdfPreview';

import { printableResume } from '../components/pdf/pdfContent.js';
import {exportIssues} from '../utils/resumeQuality.js';

const unverified = plan => new Set(plan.changes.filter(c => c.quote).map(c => c.id));
const outline =
  'rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50';
const labels = {
  skill: 'JD skill',
  qualification: 'JD qualification',
  summary: 'Summary',
  bullet: 'Rewrite',
};
export default function QuickResume({ source, style, jd, close }) {
  const review = useRef(null);
  const mobile = useCompactViewport();
  const [view, setView] = useState('pdf');
  const [zoom, setZoom] = useState(false);
  const dialog = useRef(null);
  const navigate = useNavigate();
  const initial = useMemo(() => quickPlan(source.resumeData, jd), [source, jd]);
  const [plan, setPlan] = useState(initial);
  const [phase, setPhase] = useState(initial.localOnly ? 'skipped' : 'working');
  const [excluded, setExcluded] = useState(() => unverified(initial));
  const [edits, setEdits] = useState({});
  const [repair, setRepair] = useState(true);
  const [trim, setTrim] = useState(true);
  const [rank, setRank] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [compact, setCompact] = useState(false);
  const [title, setTitle] = useState('');
  const [custom, setCustom] = useState('');
  const [extra, setExtra] = useState([]);
  const skip = useRef(false),
    manualLayout = useRef(false),
    pending = useRef(null);
  const getBlob = useDocumentBlob();
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!mobile || !viewport) return;
    const el = dialog.current;
    const resize = () => {
      const keyboard = viewport.scale === 1 && window.innerHeight - viewport.height > 120;
      el.classList.toggle('keyboard', keyboard);
      el.style.height = keyboard ? viewport.height + 'px' : '';
      el.style.top = keyboard ? viewport.offsetTop + 'px' : '';
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
      el.classList.remove('keyboard');
      el.style.height = '';
      el.style.top = '';
    };
  }, [mobile]);
  const working = phase === 'working';
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (initial.localOnly) return;
    let active = true;
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => {
      api
        .post('/ai/quick-resume', initial.request, { timeout: 14000, signal: controller.signal })
        .then(({ data }) => {
          if (!active || skip.current) return;
          if (!data?.success) throw Error('Unavailable');
          const next = initial.refine(data);
          setExcluded(unverified(next));
          setPlan(next);
          setPhase('ready');
        })
        .catch(() => {
          if (active && !skip.current) setPhase('local');
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [initial, jd, source]);
  const choices = useMemo(
    () => [...plan.changes, ...extra].map((c) => ({ ...c, text: edits[c.id] ?? c.text })),
    [plan, edits, extra],
  );
  const selected = useMemo(
    () => new Set(choices.filter((c) => !excluded.has(c.id) && c.text.trim()).map((c) => c.id)),
    [choices, excluded],
  );
  const data = useMemo(
    () => assembleQuick(source.resumeData, { ...plan, changes: choices }, selected, rank, repair, trim),
    [source, plan, choices, selected, rank, repair, trim],
  );
  const [filter, setFilter] = useState('all');
  const additions = choices.filter(c => c.quote);
  const visibleChoices = choices.filter(c => filter === 'all' ||
    (filter === 'verify' ? c.quote : !c.quote));
  const layout = useMemo(
    () =>
      compact
        ? {
            ...style,
            margins: 'compact',
            lineSpacing: 'tight',
            fontSize: Math.min(10, style?.fontSize || 10),
          }
        : style,
    [compact, style],
  );
  const name = title.trim() || quickTitle(source.resumeData, plan);
  const filename = (name.replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 120) || 'Resume') + '.pdf';
  const canExport = !working && !busy && !custom.trim() && (!selected.size || confirmed);
  const issues = useMemo(()=>exportIssues(data),[data]);
  const pdfAllowed = !issues.length && canExport;
  const update = (id, keep) => {
    const next = new Set(excluded);
    if (keep) next.delete(id);
    else next.add(id);
    setExcluded(next);
    setConfirmed(false);
  };
  const finish = async (save) => {
    if (!canExport || (!save && !pdfAllowed)) return;
    setBusy(true);
    setError('');
    try {
      if (save) {
        const response = await api.post('/resume', {
          title: name,
          resumeData: data,
          templateName: source.templateName,
          documentStyle: layout,
        });
        const id = response.data?._id || response.data?.id;
        if (!id) throw Error('Missing copy');
        close();
        navigate('/workspace/' + id, {
          state: {
            tailoredFrom: source._id,
            tailoredChanges: selected.size,
            tailoredReviewed: choices.length,
          },
        });
      } else {
        const blob = await getBlob({ data, style: layout, template: source.templateName });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.href = url;
        link.download = filename;
        dialog.current.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch {
      setError(
        save
          ? 'Could not confirm the new copy. Check your dashboard before retrying.'
          : 'PDF export failed. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };
  return createPortal(
    <dialog
      aria-labelledby="quick-title"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      className="quick-phone m-auto w-[min(100vw,72rem)] h-[96dvh] max-h-[100dvh] max-w-full p-0 bg-white text-slate-900 rounded-xl backdrop:bg-slate-950/60"
    >
      <div className="flex flex-col h-full">
        <header className="flex items-center justify-between gap-3 px-4 py-3 border-b">
          <div>
            <h2 id="quick-title" className="flex items-center gap-2 font-bold">
              <Zap size={18} className="text-cyan-700" />
              Quick Resume
            </h2>
            <p className="text-xs text-slate-500">Original unchanged</p>
          </div>
          <button
            type="button"
            className={outline}
            disabled={busy}
            aria-label="Close Quick Resume"
            onClick={close}
          >
            <X size={18} />
          </button>
        </header>
        {mobile && (
          <nav
            aria-label="Quick Resume views"
            className="flex gap-2 px-3 border-b text-sm font-semibold"
          >
            <button
              type="button"
              aria-pressed={view === 'pdf'}
              className="flex-1 rounded-t-lg"
              onClick={() => setView('pdf')}
            >
              PDF preview
            </button>
            <button
              type="button"
              aria-pressed={view === 'review'}
              className="flex-1 rounded-t-lg"
              onClick={() => setView('review')}
            >
              Review ({selected.size})
            </button>
            {view === 'pdf' && (
              <button type="button" className="px-2" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
                {zoom ? 'Fit page' : 'Zoom in'}
              </button>
            )}
          </nav>
        )}
        <div className="quick-body flex-1 min-h-0 overflow-hidden lg:grid lg:grid-cols-[minmax(320px,39%)_1fr]">
          <section
            className={
              'bg-slate-200 lg:col-start-2 lg:row-start-1 overflow-auto relative ' +
              (view === 'pdf' ? '' : 'inactive')
            }
          >
            <div className="text-center text-xs bg-slate-800 text-white py-2 px-3">
              {issues.length ? 'Before downloading, add '+issues.join(' and ')+'. Save a copy to edit it.' : working
                ? 'Tailoring your wording…'
                : selected.size && !confirmed
                  ? 'Review selected edits before downloading.'
                  : 'PDF preview'}
            </div>
            <PdfPreview
              data={data}
              style={layout}
              template={source.templateName}
              getBlob={getBlob}
              zoom={mobile && zoom}
              delay={150}
              onPages={(pages) => {
                if (!manualLayout.current && !busy && !confirmed && pages > 1 && !compact)
                  setCompact(true);
              }}
            />
          </section>
          <section
            ref={review}
            className={
              'lg:row-start-1 lg:col-start-1 overflow-y-auto p-4 space-y-4 text-sm ' +
              (view === 'review' ? '' : 'inactive')
            }
          >
            <div role="status" className="text-xs text-slate-600">
              {working ? (
                <div className="flex flex-wrap gap-2 items-center">
                  <Loader2 size={16} className="animate-spin" />
                  Refining wording with AI…
                  <button
                    type="button"
                    className={outline}
                    onClick={() => {
                      skip.current = true;
                      pending.current?.abort();
                      setPhase('skipped');
                    }}
                  >
                    Use instant draft
                  </button>
                </div>
              ) : phase === 'ready' ? (
                selected.size ? 'AI draft ready. Review the wording before you export.' : 'AI draft ready. Your original wording was retained.'
              ) : phase === 'skipped' ? (
                'Instant draft ready using your saved details.'
              ) : (
                'AI unavailable. Your instant draft uses your saved details and the job description.'
              )}
            </div>
            {!!issues.length && <p role="alert" className="text-xs text-red-800">
              Add {issues.join(' and ')} before downloading. Save a copy to edit it.
            </p>}
            {rank && plan.profile && !choices.some(c=>c.kind==='summary' && selected.has(c.id)) && <p className="text-xs text-slate-600">Profile assembled from your role, projects and matching skills. Turn off prioritization to restore the original.</p>}
            {plan.shortened && (
              <p className="text-xs text-amber-800">
                Long posting. AI used the beginning and end. Local matching checked the full description.
              </p>
            )}
            <fieldset disabled={working || busy} className="min-w-0 space-y-3">
              {plan.match.total > 0 && (
                <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <h3 className="font-semibold text-sm">Job keywords in your original resume</h3>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {plan.match.mentioned.map(term => <span key={term} className="break-words max-w-full rounded-md bg-emerald-50 text-emerald-900 px-2 py-1">✓ {term}</span>)}
                    {plan.match.notFound.map(term => <span key={term} className="break-words max-w-full rounded-md bg-amber-50 text-amber-950 px-2 py-1">Check · {term}</span>)}
                  </div>
                  <p className="text-xs text-slate-600">Keyword matches alone do not measure job fit.</p>
                </div>
              )}
              <details className="rounded-xl border border-slate-200 p-3 space-y-3">
                <summary className="cursor-pointer text-xs font-semibold">
                  File name &amp; layout{trim && plan.filteredSkills.length ? ' · ' + plan.filteredSkills.length + ' skills hidden' : ''}
                </summary>
                <label className="block text-xs font-semibold">
                  File name
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={quickTitle(source.resumeData, plan)}
                    maxLength={120}
                    className="mt-1 block w-full rounded-lg border p-2 text-sm font-normal"
                  />
                </label>
                <label className="flex gap-2 items-start text-xs">
                  <input type="checkbox" checked={rank} onChange={(e) => {setRank(e.target.checked);setConfirmed(false)}} />
                  Prioritize matching work or projects and remove duplicates. Keep job order and dates.
                </label>
                <label className="flex gap-2 items-start text-xs">
                  <input
                    type="checkbox"
                    checked={compact}
                    onChange={(e) => {
                      manualLayout.current = true;
                      setCompact(e.target.checked);
                    }}
                  />
                  Compact spacing for shorter PDFs
                </label>
                {rank && <p className="text-xs text-slate-600">
                  Section order · {printableResume(data).sections.map(s => s.title).join(' → ')}
                </p>}
                {!!plan.repairs.length && (
                  <label className="flex items-start gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={repair}
                      onChange={(e) => {
                        setRepair(e.target.checked);
                        setConfirmed(false);
                      }}
                    />
                    Clean up imported formatting · {plan.repairs.join(', ')}
                  </label>
                )}
                {!!plan.filteredSkills.length && (
                  <details className="text-xs">
                    <summary className="cursor-pointer">
                      Skills ·{' '}
                      {trim ? plan.filteredSkills.length + ' lower-priority items hidden' : 'All shown'}
                    </summary>
                    <label className="flex gap-2 py-2">
                      <input
                        type="checkbox"
                        checked={trim}
                        onChange={(e) => {
                          setTrim(e.target.checked);
                          setConfirmed(false);
                        }}
                      />
                      Shorten long skill lists for this role
                    </label>
                    <p className="break-words">{plan.filteredSkills.join(', ')}</p>
                  </details>
                )}
              </details>
              {plan.alternatives.map((a, i) => (
                <details className="text-xs" key={i}>
                  <summary className="cursor-pointer text-slate-700">
                    {a.matched.length
                      ? 'One option is enough · matched ' + a.matched.join(', ')
                      : 'Choose one requirement · review the alternatives'}
                  </summary>
                  <p>{a.quote}</p>
                </details>
              ))}
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">
                  {choices.length ? `${selected.size} of ${choices.length} selected` : working ? 'Checking wording…' : 'No edits to review'}
                </h3>
                {additions.some(c => selected.has(c.id)) && <button
                  type="button"
                  className={outline}
                  onClick={() => {
                    setExcluded(
                      new Set(
                        choices
                          .filter((c) => ['skill', 'qualification'].includes(c.kind))
                          .map((c) => c.id)
                          .concat([...excluded]),
                      ),
                    );
                    setConfirmed(false);
                  }}
                >
                  Remove JD additions
                </button>}
              </div>
              {additions.length > 0 && <>
                <div role="group" aria-label="Filter suggestions" className="flex gap-1 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
                  {[['all','All',choices.length],['edits','Edits',choices.length-additions.length],['verify','Verify',additions.length]].map(([id,label,count]) =>
                    <button key={id} type="button" aria-pressed={filter === id}
                      onClick={() => setFilter(id)}
                      className={'flex-1 py-2 rounded-md ' + (filter === id ? 'bg-white text-cyan-900 shadow-sm' : 'text-slate-600')}>
                      {label} ({count})
                    </button>)}
                </div>
                <p className="text-xs text-slate-600">Items marked Verify come from the job post. Only select claims you can support.</p>
              </>}
              {visibleChoices.map((c) => (
                <article
                  key={c.id}
                  className={
                    'rounded-xl border p-3 space-y-2 ' +
                    (excluded.has(c.id)
                      ? 'border-slate-200 bg-slate-50'
                      : c.quote
                        ? 'border-amber-300 bg-amber-50'
                        : 'border-cyan-300 bg-white shadow-sm')
                  }
                >
                  <label className="flex gap-2 items-center font-semibold text-xs break-words">
                    <input
                      aria-label={'Keep ' + c.text}
                      type="checkbox"
                      checked={!excluded.has(c.id)}
                      onChange={(e) => update(c.id, e.target.checked)}
                    />
                    {labels[c.kind]}
                    {c.location ? ' · ' + c.location : ''}
                    {c.quote ? ' · Verify' : ''}
                  </label>
                  {c.original && (
                    <details className="text-xs text-slate-600 break-words">
                      <summary className="cursor-pointer font-medium text-cyan-800 py-1">Compare original</summary>
                      <p className="mt-1 border-l-2 pl-2 leading-relaxed">{c.original}</p>
                    </details>
                  )}
                  <textarea
                    aria-label={labels[c.kind] + ' wording'}
                    rows={c.kind === 'skill' ? 1 : 3}
                    className="quick-wording w-full border rounded-lg bg-white p-2 text-sm focus:ring-2 focus:ring-cyan-600 disabled:text-slate-500"
                    disabled={excluded.has(c.id)}
                    value={c.text}
                    maxLength={c.kind === 'skill' ? 80 : 650}
                    onChange={(e) => {
                      setEdits({ ...edits, [c.id]: e.target.value });
                      setConfirmed(false);
                    }}
                  />
                  {c.quote && (
                    <p className="text-xs text-amber-950 break-words">From the JD · {c.quote}</p>
                  )}
                </article>
              ))}
              <details className="text-xs border rounded-xl p-3">
                <summary className="cursor-pointer font-semibold">Review full job description</summary>
                <div className="space-y-2 mt-2">
                  {plan.jdLines.map((line, i) => (
                    <p key={i} className="break-words">
                      {line}{' '}
                      {line.length <= 400 && (
                        <button
                          type="button"
                          disabled={!!custom.trim()}
                          className="text-cyan-800 underline disabled:opacity-50"
                          onClick={() => {
                            setCustom(line);
                            review.current.querySelector('textarea[data-custom]').focus();
                          }}
                        >
                          Use wording
                        </button>
                      )}
                    </p>
                  ))}
                </div>
              </details>
              <div>
                <label className="text-xs font-semibold">
                  Add a missing qualification
                  <textarea
                    data-custom=""
                    rows={2}
                    maxLength={400}
                    className="w-full mt-1 border rounded-lg p-2 text-sm"
                    value={custom}
                    placeholder="Describe what you actually did"
                    onChange={(e) => setCustom(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  disabled={!custom.trim()}
                  className={outline}
                  onClick={() => {
                    setExtra([
                      ...extra,
                      { id: 'extra-' + extra.length, kind: 'qualification', text: custom.trim() },
                    ]);
                    setCustom('');
                    setConfirmed(false);
                  }}
                >
                  Add to draft
                </button>
              </div>
            </fieldset>
          </section>
        </div>
        <footer className="border-t bg-white p-3 flex flex-wrap items-center gap-3 justify-end">
          {mobile && working && view === 'pdf' && (
            <button
              type="button"
              className="w-full font-semibold text-cyan-800 text-sm"
              onClick={() => {
                skip.current = true;
                pending.current?.abort();
                setPhase('skipped');
              }}
            >
              Use instant draft
            </button>
          )}
          {mobile && custom.trim() && (
            <p className="text-xs w-full">Add or clear the unfinished qualification in Review.</p>
          )}
          {error && (
            <p role="alert" className="text-red-700 text-xs">
              {error}
            </p>
          )}
          {phase === 'ready' && !!selected.size && !confirmed && !custom.trim() && !extra.length && !Object.keys(edits).length && (
            <button type="button" className={outline} disabled={busy}
              onClick={() => {
                setPlan(initial);
                setFilter('all');
                setExcluded(unverified(initial));
                setEdits({});
                setExtra([]);
                setPhase('skipped');
              }}>
              Use saved wording
            </button>
          )}
          {!!selected.size && !working && (
            <label className="flex items-center gap-2 mr-auto text-xs font-semibold">
              <input
                type="checkbox"
                className="w-4 h-4"
                checked={confirmed}
                disabled={busy}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              I confirm the selected changes are accurate.
            </label>
          )}
          <button
            type="button"
            className={outline + ' flex items-center gap-2'}
            disabled={!canExport}
            onClick={() => finish(true)}
          >
            <Copy size={15} />
            Save a copy
          </button>
          {mobile ? (
            <PhoneExport
              data={data}
              layout={layout}
              getBlob={getBlob}
              template={source.templateName}
              filename={filename}
              approved={pdfAllowed}
              busy={busy}
            />
          ) : (
            <button
              type="button"
              className="bg-cyan-700 rounded-lg px-4 py-2 text-sm text-white font-semibold flex gap-2 items-center disabled:opacity-50"
              disabled={!pdfAllowed}
              onClick={() => finish(false)}
            >
              <Download size={16} />
              Download PDF
            </button>
          )}
        </footer>
      </div>
    </dialog>,
    document.body,
  );
}
