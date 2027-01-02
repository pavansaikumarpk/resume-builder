import { keepGuest, discardGuest } from '../utils/guestTransfer';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import { review, extractLocal } from './guestReview.js';
import { reportEvent } from '../utils/telemetry.js';
import { QuickMatchResult } from '../components/QuickMatchResult';
import FeedbackPanel from '../components/FeedbackPanel';

export default function GuestCheck() {
  const [keep, setKeep] = useState(false);
  React.useEffect(() => { discardGuest(); }, []);
  function continueCheck() {
    discardGuest();
    if (keep && resume.trim().length >= 40) keepGuest(resume, jd);
  }
  const [resume, setResume] = useState(''),
    [jd, setJD] = useState(''),
    [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const results = React.useRef(null);
  async function loadPDF(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      setResume(await extractLocal(file));
      setResult(null);
    } catch (err) {
      setError(
        /^(Choose|No selectable|This resume)/.test(err.message)
          ? err.message
          : 'Could not read this PDF. Try an unlocked file or paste your text.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b bg-white">
        <nav className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <img src="/haveresume-mark.svg" width="32" height="32" alt="" />
            haveResume
          </Link>
          <Link
            to="/"
            onClick={() => window.scrollTo(0, 0)}
            className="flex items-center gap-1 text-sm text-slate-600"
          >
            <ArrowLeft size={15} /> Home
          </Link>
        </nav>
      </header>
      <main className="max-w-4xl mx-auto px-4 py-8 space-y-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Check your resume for a job</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Paste your resume or select a PDF. Add the job description to get a personal checklist and
            see which lines to highlight. No account required.
          </p>
          <p className="mt-3 flex items-start gap-2 text-xs text-emerald-800">
            <ShieldCheck size={16} className="shrink-0" /> This check runs in your browser. The text is
            not sent to a server or saved by this page.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setResult(review(resume, jd));
            requestAnimationFrame(() => results.current?.focus());
            reportEvent('guest_check_complete');
          }}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="font-semibold">
              Read PDF on this device
              <input
                type="file"
                disabled={busy || !!resume}
                accept=".pdf,application/pdf"
                onChange={loadPDF}
                className="block mt-1 w-full max-w-[250px] file:rounded-md file:border file:px-3 file:py-2 file:bg-white"
              />
            </label>
            <button
              type="button"
              disabled={busy || !!resume || !!jd}
              className="text-blue-700 font-semibold disabled:hidden"
              onClick={() => {
                setResume(
                  'Built a Java library application with Spring Boot and MySQL. Tested the search endpoints with JUnit.',
                );
                setJD(
                  'Build a Java service with Spring Boot. Develop automated tests using JUnit. Maintain deployment pipelines using Docker and Kubernetes.',
                );
              }}
            >
              Try sample text
            </button>
            {busy && <span role="status">Reading PDF…</span>}
            {error && <span role="alert">{error}</span>}
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            <label className="block text-sm font-semibold">
              Your resume
              <textarea
                disabled={busy}
                required
                minLength={20}
                maxLength={100000}
                value={resume}
                onChange={(e) => {
                  setResume(e.target.value);
                  setResult(null);
                }}
                rows={8}
                placeholder="Paste resume text…"
                className="mt-2 block w-full rounded-xl border border-slate-200 bg-white p-3 text-base font-normal leading-6"
              />
            </label>
            <label className="block text-sm font-semibold">
              Job description
              <textarea
                required
                minLength={20}
                maxLength={30000}
                value={jd}
                onChange={(e) => {
                  setJD(e.target.value);
                  setResult(null);
                }}
                rows={8}
                placeholder="Paste the job description…"
                className="mt-2 block w-full rounded-xl border border-slate-200 bg-white p-3 text-base font-normal leading-6"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              className="min-h-12 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              disabled={resume.trim().length < 20 || jd.trim().length < 20}
            >
              Check matching terms
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError('');
                setKeep(false);
                discardGuest();
                setResume('');
                setJD('');
                setResult(null);
              }}
              className="rounded-lg border bg-white px-4 py-3 text-sm"
            >
              Clear text
            </button>
          </div>
        </form>
        {result && (
          <section
            tabIndex={-1}
            ref={results}
            aria-live="polite"
            className="space-y-4 rounded-xl border bg-white p-4 sm:p-6 focus:outline-blue-600"
          >
            <QuickMatchResult match={result} />
            <div className="space-y-2 text-sm break-words">
              <h2 className="text-lg font-bold">Your application checklist</h2>
              {result.evidence.length > 0 ? (
                <>
                  <h3 className="font-semibold">Consider moving these lines up</h3>
                  {result.evidence.map((line, i) => (
                    <p className="border-l-2 border-emerald-500 pl-3" key={i}>
                      {line}
                    </p>
                  ))}
                </>
              ) : (
                <p>
                  We found little shared wording. Pick a job responsibility and describe a project where
                  you did similar work.
                </p>
              )}
              {result.gaps.length > 0 && (
                <>
                  <h3 className="font-semibold">Check whether you addressed these responsibilities</h3>
                  {result.gaps.map((line, i) => (
                    <p key={i} className="border-l-2 border-amber-400 pl-3">
                      {line}
                    </p>
                  ))}
                </>
              )}
              <p className="text-slate-600">
                This uses shared words and can miss synonyms. For each claim, describe what you did, how
                you did it and a result you can verify.
              </p>
              <button
                className="rounded-lg border border-blue-200 p-3 text-blue-700 font-semibold"
                onClick={() => {
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(
                    new Blob([result.notes], { type: 'text/plain;charset=utf-8' }),
                  );
                  a.download = 'HaveResume-checklist.txt';
                  document.body.append(a);
                  a.click();
                  a.remove();
                  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
                  reportEvent('checklist_download');
                }}
              >
                Download my checklist
              </button>
            </div>
            <FeedbackPanel source="guest_check" prompt question="Was this resume check useful?" />
            <div className="border-t pt-4">
              <h2 className="font-semibold">Want tailored, evidence-based wording?</h2>
              <p className="mt-1 text-sm text-slate-600">
                Create an account to import your resume, review AI-generated improvements, edit the
                result and export a PDF. Your pasted text is not automatically transferred.
              </p>
              {resume.trim().length >= 40 && (
                <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={keep} className="mt-1"
                    onChange={event => setKeep(event.target.checked)} />
                  Keep my resume text and job description in this tab for 10 minutes.
                  Refreshing clears them. Upload requires confirmation on the dashboard.
                </label>
              )}
              <Link onClick={continueCheck}
                to="/signup"
                className="mt-3 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white"
              >
                Tailor my resume <ArrowRight size={16} />
              </Link>
              <Link to="/login" onClick={continueCheck} className="ml-4 text-sm font-semibold text-blue-700">Sign in</Link>
            </div>
          </section>
        )}
        <p className="text-xs text-slate-500">
          <a className="underline" href="/privacy.html">
            Privacy and data use
          </a>
        </p>
      </main>
    </div>
  );
}
