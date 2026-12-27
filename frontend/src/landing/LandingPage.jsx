import Support from './Support';
import React, { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronDown,
  FileText,
  LockKeyhole,
  Menu,
  MousePointerClick,
  ScanText,
  Sparkles,
  X,
} from 'lucide-react';
import { reportEvent } from '../utils/telemetry';
import '@fontsource-variable/dm-sans';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './home.css';

const SampleDemo = lazy(() => import('./SampleDemo').then((m) => ({ default: m.SampleDemo })));
const examples = [
  {
    role: 'Backend engineer',
    title: 'Library management system',
    tools: 'Java, Spring Boot, MySQL, JUnit',
    before:
      'Worked on a library application. Used Java, Spring Boot and MySQL. Built book search and borrowing APIs and tested them with JUnit.',
    lead: 'Built APIs',
    after: ' for book search and borrowing with Java, Spring Boot and MySQL.',
    second: 'Tested both endpoints with JUnit.',
    why: 'Leads with the APIs and shows how you tested them.',
  },
  {
    role: 'Data analyst',
    title: 'Campus placement dashboard',
    tools: 'SQL, Excel, Power BI',
    before:
      'Worked with placement data. Used SQL to find duplicate rows, cleaned the sheet in Excel and made department charts in Power BI.',
    lead: 'Identified duplicate placement records',
    after: ' with SQL and cleaned the source data in Excel.',
    second: 'Compared departments in a Power BI dashboard.',
    why: 'Shows the data problem before naming the tools.',
  },
  {
    role: 'Marketing intern',
    title: 'College festival outreach',
    tools: 'Instagram, Canva, Google Sheets',
    before:
      'Helped with marketing for the festival. Made posters in Canva, posted on Instagram and kept a spreadsheet of registrations in Google Sheets.',
    lead: 'Created Instagram posts',
    after: ' in Canva to promote the college festival.',
    second: 'Tracked event registrations in Google Sheets.',
    why: 'Connects the creative work to the event and the follow-up.',
  },
];
function Comparison() {
  const [idx, choose] = useState(0),
    [after, set] = useState(true);
  const job = examples[idx];
  return (
    <section id="compare" className="comparison" aria-label="Interactive resume comparison">
      <div className="jobbar">
        <ScanText size={19} />
        <select
          aria-label="Example job"
          value={idx}
          onChange={(e) => {
            choose(Number(e.target.value));
            reportEvent('demo_role');
          }}
        >
          {examples.map((x, i) => (
            <option key={i} value={i}>
              {x.role}
            </option>
          ))}
        </select>
        <ChevronDown size={16} />
        <div className="toggle">
          {['Before', 'After'].map((x, i) => (
            <button
              key={x}
              aria-pressed={i === Number(after)}
              onClick={() => {
                set(!!i);
                reportEvent('demo_compare');
              }}
            >
              {x}
            </button>
          ))}
        </div>
      </div>
      <div className="sheet" aria-live="polite">
        <div className="sheethead">
          <strong>Aarav Rao</strong>
          <span>Sample resume</span>
        </div>
        <p className="contact">Bengaluru, India &nbsp; / &nbsp; aarav@example.com</p>
        <h3>Selected project</h3>
        <h4>{job.title}</h4>
        <ul>
          {after ? (
            <>
              <li>
                <mark>{job.lead}</mark>
                {job.after}
              </li>
              <li>{job.second}</li>
            </>
          ) : (
            <li>{job.before}</li>
          )}
        </ul>
        <h3>Skills</h3>
        <p>{job.tools}</p>
      </div>
      <div className="why">
        <Sparkles size={18} />
        <span>{after ? job.why : 'The original lists tasks. Select After to see the rewrite.'}</span>
      </div>
    </section>
  );
}
const guides = [
  ['student-resume-guide', 'Your first student resume'],
  ['resume-with-no-experience', 'A resume with no work experience'],
  ['resume-keyword-checker', 'Check resume keywords against a job'],
  ['software-engineer-resume', 'Software engineering project examples'],
  ['data-analyst-resume', 'Data analyst resume examples'],
];
export function LandingPage() {
  React.useEffect(() => {
    const canonical = document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = 'https://haveresume.com/';
    document.head.append(canonical);
    const target = document.getElementById(window.location.hash.slice(1));
    let active = true;
    if (target)
      (document.fonts?.ready || Promise.resolve()).then(() => {
        if (active) target.scrollIntoView();
      });
    return () => {
      active = false;
      canonical.remove();
    };
  }, []);
  const [menu, show] = useState(false),
    [demo, open] = useState(false);
  return (
    <div className="home">
      <header>
        <nav className="wrap">
          <Link to="/" className="brand">
            <img src="/haveresume-mark.svg" alt="" width="33" height="33" />
            haveResume
          </Link>
          <div
            id="site-links"
            className={menu ? 'navlinks showing' : 'navlinks'}
            onClick={() => show(false)}
          >
            <a href="#compare">Live example</a>
            <a href="#pricing">Pricing</a>
            <a href="#guides">Guides</a>
            <a href="#support">Support</a>
          </div>
          <Link to="/login" className="login">
            Sign in
          </Link>
          <Link to="/signup" className="start">
            Get started free <ArrowRight size={16} />
          </Link>
          <button
            className="hamburger"
            aria-label="Menu"
            aria-controls="site-links"
            aria-expanded={menu}
            onClick={() => show(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </nav>
      </header>
      <main>
        <div className="wrap showcase">
          <div className="intro">
            <p className="kicker">
              <span /> Free resume builder
            </p>
            <h1>
              One resume.
              <br />
              <em>Tailored to the job.</em>
            </h1>
            <p className="introcopy">
              Paste a job description. See which skills match, turn your projects into sharper bullet
              points, and export a clean PDF.
            </p>
            <div className="ctas">
              <Link className="primary" to="/check">
                Check my resume <ArrowRight size={19} />
              </Link>
              <Link className="secondary" to="/signup">
                Build a resume
              </Link>
            </div>
            <p className="fine">
              <LockKeyhole size={14} /> The check runs in your browser. No signup needed.
            </p>
          </div>
          <Comparison />
        </div>
        <div className="benefits">
          <div className="wrap">
            {[
              [ScanText, 'Check the fit', 'Compare your wording with the posting.'],
              [MousePointerClick, 'Choose every edit', 'Review and change AI suggestions.'],
              [FileText, 'Export a PDF', 'Download without a payment step.'],
            ].map(([Icon, title, text]) => (
              <div key={title}>
                <Icon />
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <section className="wrap deep" id="sample-demo">
          <div>
            <p className="kicker">Interactive walkthrough</p>
            <h2>Try the editor on a sample.</h2>
            <p>
              Choose between rewrites, remove a repeated point and undo any change. The fictional resume
              updates as you go.
            </p>
          </div>
          <button className="secondary" aria-expanded={demo} onClick={() => open(!demo)}>
            {demo ? 'Close walkthrough' : 'Try the sample'}
            <ChevronDown size={18} />
          </button>
          {demo && (
            <div className="walk">
              <Suspense fallback={<p role="status">Loading editor…</p>}>
                <SampleDemo />
              </Suspense>
            </div>
          )}
        </section>
        <section className="pricing" id="pricing">
          <div className="wrap pair">
            <div>
              <p className="kicker">Pricing</p>
              <h2>
                Free to build.
                <br />
                <em>Free to download.</em>
              </h2>
              <p>
                HaveResume currently costs ₹0. No card or subscription is required. AI requests have
                usage limits and may be temporarily unavailable.
              </p>
            </div>
            <div className="plan">
              <h3>What’s included</h3>
              {[
                'Guest keyword check without an account',
                'Resume builder, templates and PDF import with signup',
                'AI suggestions you can edit or skip',
                'PDF downloads without a checkout',
              ].map((text) => (
                <p key={text}>
                  <Check size={18} />
                  {text}
                </p>
              ))}
              <Link className="primary" to="/signup">
                Create a free account <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </section>
        <section className="wrap pair" id="guides">
          <div>
            <p className="kicker">Resume guides</p>
            <h2>Start with an example.</h2>
            <p>Find the strongest evidence in your coursework, projects and internships.</p>
          </div>
          <div>
            {guides.map(([path, text]) => (
              <a className="guide" key={path} href={'/' + path + '.html'}>
                {text}
                <ArrowRight size={17} />
              </a>
            ))}
          </div>
        </section>
        <section className="wrap pair support">
          <div>
            <p className="kicker">Behind HaveResume</p>
            <h2>Built by Sai.</h2>
            <p>
              I built HaveResume to help students spend less time rewriting the same resume for each
              application. Tell me where you got stuck or what helped.
            </p>
            <Link to="/feedback" className="guide">
              Share anonymous feedback <ArrowRight size={17} />
            </Link>
            <h3 className="mt-8">Who sees your resume?</h3>
            <p>
              The guest check stays on this device. Your saved resumes are private by default. Anyone
              with a public link you enable can read the shared details.
            </p>
            <p>
              AI tools and PDF import can send relevant text to an external provider, including Groq.
              Leave out confidential information.
            </p>
            <a className="guide" href="/privacy.html">
              Privacy and data use <ArrowRight size={17} />
            </a>
          </div>
          <Support />
        </section>
      </main>
      <footer>
        <div className="wrap">
          <strong>haveResume</strong>
          <a href="/privacy.html">Privacy</a>
          <Link to="/feedback">Feedback</Link>
          <a href="/campus.html">For placement teams</a>
        </div>
      </footer>
    </div>
  );
}
