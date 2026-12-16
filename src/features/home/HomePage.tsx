import { IonContent, IonIcon, IonPage } from '@ionic/react';
import { arrowForward, closeOutline, menuOutline } from 'ionicons/icons';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { COMPANY } from '../../data/catalog';
import { SCENARIO_JOB_ID } from '../../data/requests';
import { STAGE_INFO, stageIndex } from '../../domain/stages';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { ROADMAP } from '../resources/roadmap';
import { MODULES } from '../shell/modules';
import { notify } from '../shell/ui';
import './home.css';

const SECTIONS = [
  ['operations', 'How it works'],
  ['platform', 'Platform'],
  ['automation', 'Automation'],
  ['field', 'Field'],
  ['roadmap', 'Roadmap'],
] as const;

const LIFECYCLE = [
  ['Request', 'An email arrives and is read into requirements and gaps.'],
  ['Scope', 'The Foreman confirms measurements and conditions on site.'],
  ['Estimate', 'Fixed rules price volume, loads, labor and equipment.'],
  ['Approval', 'Foreman, then management. A change resets both.'],
  ['Schedule', 'Weather and availability shape trucks and crews.'],
  ['Field', 'Assigned crews clock time and record progress.'],
  ['Invoice', 'Reviewed work is billed and released with authority.'],
];

const AUTOMATION = [
  ['AI-assisted interpretation', 'Drafts requirements from a request for a person to check.', 'Simulated'],
  ['Missing-information detection', 'Flags gaps such as utility locates before anyone commits.', 'Simulated'],
  ['Fixed-rule estimating', 'The same inputs always give the same price.', 'Working'],
  ['Human-controlled approvals', 'Nothing is scheduled or billed without sign-off.', 'Working'],
  [
    'Weather-aware scheduling',
    'Moves the start to a dry day before trucks and crews are committed.',
    'Simulated forecast',
  ],
  ['Resource allocation', 'Blocks double-booking a person, truck or machine.', 'Working'],
];

const IMPACT = [
  ['Less waiting', 'One record moves from request to invoice, so nobody retypes it.'],
  ['Better crew use', 'Availability and assignments are visible before dispatch.'],
  ['Lower idle equipment cost', 'Weather risk is weighed before trucks are committed.'],
  ['Traceable decisions', 'Every price, approval and change has a name and a time.'],
  ['Clear visibility', 'Owners see pending work and money without chasing anyone.'],
];

/** An original composition of the operational interface. Not live data. */
const HeroVisual: React.FC = () => (
  <div className="hero-visual" aria-hidden="true">
    <svg viewBox="0 0 520 250" className="hero-terrain">
      <rect width="520" height="250" fill="#293740" />
      <g stroke="#3d4d58" strokeWidth="1">
        {[40, 80, 120, 160, 200].map((y) => (
          <path key={y} d={`M0 ${y} H520`} />
        ))}
        {[65, 130, 195, 260, 325, 390, 455].map((x) => (
          <path key={x} d={`M${x} 0 V250`} />
        ))}
      </g>
      <path d="M0 170 H150 L190 215 H360 L400 170 H520 V250 H0 Z" fill="#6f5238" />
      <path d="M0 170 H150 L190 215 H360 L400 170 H520" fill="none" stroke="#e8ad32" strokeWidth="3" />
      <g fill="#e8ad32">
        <rect x="70" y="122" width="72" height="34" />
        <rect x="88" y="98" width="34" height="26" />
        <path d="M140 126 L204 92 L244 142 L232 150 L200 112 L146 142 Z" />
        <path d="M224 144 l34 0 -6 24 -30 -4 z" />
      </g>
      <rect x="60" y="154" width="94" height="16" rx="8" fill="#14212b" />
      <g>
        <rect x="392" y="126" width="70" height="30" fill="#f7f7f3" />
        <rect x="464" y="134" width="30" height="22" fill="#e8ad32" />
        <circle cx="410" cy="162" r="10" fill="#14212b" />
        <circle cx="448" cy="162" r="10" fill="#14212b" />
        <circle cx="482" cy="162" r="10" fill="#14212b" />
      </g>
    </svg>
    <div className="hero-cards">
      <div>
        <small>Request</small>
        <b>Building pad, 120 × 60 × 3 ft</b>
      </div>
      <div>
        <small>Estimate</small>
        <b>800 yd³ · 84 loads</b>
      </div>
      <div>
        <small>Approvals</small>
        <b>Foreman ✓ Owner ✓</b>
      </div>
    </div>
  </div>
);

const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const simulateRequest = useHerOpsStore((state) => state.simulateRequest);
  const setRole = useHerOpsStore((state) => state.setRole);
  const jumpTo = useHerOpsStore((state) => state.jumpTo);
  const content = useRef<HTMLIonContentElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const scrollTo = (id: string) => {
    setMenuOpen(false);
    const target = document.getElementById(id);
    if (target) void content.current?.scrollToPoint(0, target.offsetTop - 64, 400);
  };

  const scenarioStage = () => useHerOpsStore.getState().data.jobs.find((job) => job.id === SCENARIO_JOB_ID)?.stage;

  // Opens the demonstration job as whoever has the next step, so the first click always works.
  const openScenario = () => {
    const stage = scenarioStage();
    if (stage) setRole(STAGE_INFO[stage].role ?? 'owner');
    navigate(`/app/jobs/${SCENARIO_JOB_ID}`);
  };

  const launch = () => {
    simulateRequest();
    openScenario();
  };

  const openFieldView = () => {
    // A fresh visitor has nothing assigned yet, so start them at a dispatched job.
    if (!scenarioStage()) jumpTo('dispatched');
    const stage = scenarioStage()!;
    if (stageIndex(stage) < stageIndex('dispatched')) {
      notify('The crew view opens once this job is dispatched. Here is the next step toward it.');
      openScenario();
      return;
    }
    setRole('employee');
    navigate(`/app/jobs/${SCENARIO_JOB_ID}`);
  };

  const launchButton = (
    <button type="button" className="hp-button gold" onClick={launch}>
      Launch Interactive Demo <IonIcon icon={arrowForward} aria-hidden="true" />
    </button>
  );

  return (
    <IonPage>
      <IonContent ref={content}>
        <div className="hp">
          <header className="hp-header">
            <div className="hp-wrap hp-bar">
              <Link to="/" className="brand" data-testid="home-brand">
                HerOps<span>.</span>
              </Link>
              <nav className={menuOpen ? 'hp-nav open' : 'hp-nav'} aria-label="Product">
                {SECTIONS.map(([id, label]) => (
                  <button key={id} type="button" onClick={() => scrollTo(id)}>
                    {label}
                  </button>
                ))}
                <Link to="/app/dashboard">Explore HerOps</Link>
              </nav>
              <button type="button" className="hp-button gold compact" onClick={launch}>
                Launch demo
              </button>
              <button
                type="button"
                className="hp-menu"
                aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(!menuOpen)}
              >
                <IonIcon icon={menuOpen ? closeOutline : menuOutline} aria-hidden="true" />
              </button>
            </div>
          </header>

          <main>
            <section className="hp-hero">
              <div className="hp-wrap hp-hero-grid">
                <div>
                  <p className="hp-eyebrow">HerOps · Intelligent Construction Operations</p>
                  <h1>From request to revenue.</h1>
                  <p className="hp-lead">
                    One platform that carries a construction job from the first email to the released invoice, with
                    people approving every commitment.
                  </p>
                  <div className="hp-actions">
                    {launchButton}
                    <Link className="hp-button line" to="/app/dashboard">
                      Explore HerOps
                    </Link>
                  </div>
                  <p className="hp-fine">Interactive demonstration with fictional data for {COMPANY}.</p>
                </div>
                <HeroVisual />
              </div>
            </section>

            <section id="operations" className="hp-section">
              <div className="hp-wrap">
                <h2>One connected operation</h2>
                <p className="hp-sub">Each step feeds the next. Nothing is retyped and nothing skips a check.</p>
                <ol className="hp-flow">
                  {LIFECYCLE.map(([title, text]) => (
                    <li key={title}>
                      <h3>{title}</h3>
                      <p>{text}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </section>

            <section id="platform" className="hp-section alt">
              <div className="hp-wrap">
                <h2>Explore the platform</h2>
                <p className="hp-sub">Open any module. They all read the same job records.</p>
                <ul className="hp-grid">
                  {MODULES.filter((item) => item.key !== 'roadmap').map((item) => (
                    <li key={item.key}>
                      <Link
                        to={`/app/${item.key}`}
                        onClick={() => {
                          // The gallery is a tour of the whole product, which is the Owner view.
                          setRole('owner');
                        }}
                      >
                        <IonIcon icon={item.icon} aria-hidden="true" />
                        <h3>{item.label}</h3>
                        <p>{item.blurb}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="hp-fine">Opening a module here shows it in the Owner view.</p>
              </div>
            </section>

            <section id="automation" className="hp-section dark">
              <div className="hp-wrap">
                <h2>Intelligent automation, human decisions</h2>
                <p className="hp-sub">AI interprets, fixed rules calculate, people approve.</p>
                <ul className="hp-list">
                  {AUTOMATION.map(([title, text, status]) => (
                    <li key={title}>
                      <span className={status === 'Working' ? 'hp-tag live' : 'hp-tag'}>{status} in this demo</span>
                      <h3>{title}</h3>
                      <p>{text}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="hp-section">
              <div className="hp-wrap">
                <h2>Business impact</h2>
                <p className="hp-sub">
                  Potential benefits to validate in a pilot. These are not measured customer results.
                </p>
                <ul className="hp-list">
                  {IMPACT.map(([title, text]) => (
                    <li key={title}>
                      <h3>{title}</h3>
                      <p>{text}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section id="field" className="hp-section alt">
              <div className="hp-wrap hp-split">
                <div>
                  <h2>Built for the field</h2>
                  <p className="hp-sub">Foremen and crews use the same job record from a phone.</p>
                  <ul className="hp-bullets">
                    <li>Today&rsquo;s assignment and scope</li>
                    <li>Clock in and out on site</li>
                    <li>Progress, loads and photo evidence</li>
                    <li>Submit work for review</li>
                  </ul>
                  <button type="button" className="hp-button navy" onClick={openFieldView}>
                    Open the field employee view
                  </button>
                </div>
                <div className="hp-phone" aria-hidden="true">
                  <b>Today</b>
                  <div>
                    <small>Northfield Commons building pad</small>
                    <span>07:00 · 6 trucks</span>
                  </div>
                  <em>Clock in</em>
                  <div>
                    <small>Progress</small>
                    <progress max="100" value="60" />
                  </div>
                </div>
              </div>
            </section>

            <section id="roadmap" className="hp-section">
              <div className="hp-wrap">
                <h2>Roadmap</h2>
                <ul className="hp-list three">
                  {ROADMAP.map((phase) => (
                    <li key={phase.phase}>
                      <span className="hp-tag">{phase.status}</span>
                      <h3>{phase.phase}</h3>
                      <p>{phase.items.join(' · ')}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="hp-section dark hp-cta">
              <div className="hp-wrap">
                <h2>See one job go from request to revenue.</h2>
                {launchButton}
              </div>
            </section>
          </main>

          <footer className="hp-footer">
            <div className="hp-wrap">
              HerOps demonstration. All companies, people, prices and forecasts are fictional or illustrative.
            </div>
          </footer>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default HomePage;
