import { IonContent, IonPage } from '@ionic/react';
import { arrowForward, closeOutline, menuOutline } from 'ionicons/icons';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { COMPANY } from '../../data/catalog';
import { SCENARIO_JOB_ID } from '../../data/requests';
import { STAGE_INFO, stageIndex } from '../../domain/stages';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { ROADMAP } from '../resources/roadmap';
import Icon from '../shell/Icon';
import { useScenarioEntries } from '../shell/entries';
import { MODULES } from '../shell/modules';
import { notify } from '../shell/ui';
import './home.css';

const SECTIONS = [
  ['scenarios', 'Scenarios'],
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

/** Screens captured from this demonstration, not mock-ups. */
const screen = (name: string) => `${import.meta.env.BASE_URL}assets/screens/${name}.png`;

const HeroVisual: React.FC = () => (
  <figure className="hero-visual">
    <img
      className="shot"
      src={screen('dashboard')}
      width="1800"
      height="1140"
      alt="The owner dashboard: decisions waiting, money one step from billing and where each dollar stands"
    />
    <img
      className="phone"
      src={screen('field')}
      width="780"
      height="1560"
      alt="A field worker’s phone with Clock out and the day’s instructions"
    />
  </figure>
);

const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const simulateRequest = useHerOpsStore((state) => state.simulateRequest);
  const setRole = useHerOpsStore((state) => state.setRole);
  const jumpTo = useHerOpsStore((state) => state.jumpTo);
  const entries = useScenarioEntries();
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
      Launch Interactive Demo <Icon icon={arrowForward} />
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
                <Icon icon={menuOpen ? closeOutline : menuOutline} />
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

            <section id="scenarios" className="hp-section">
              <div className="hp-wrap">
                <h2>Choose a scenario</h2>
                <p className="hp-sub">Three ways in. Each opens at the first useful screen and keeps your progress.</p>
                <ul className="hp-grid hp-scenarios">
                  <li>
                    <h3>Excavation job</h3>
                    <p>One request from email to released invoice, with every approval in between.</p>
                    <button type="button" className="hp-button navy" onClick={launch}>
                      Start the guided job
                    </button>
                  </li>
                  <li>
                    <h3>HOA resident services</h3>
                    <p>Residents request fixed-price services. The first one is complimentary.</p>
                    <button type="button" className="hp-button navy" onClick={entries.hoaResident}>
                      Open the resident link
                    </button>
                    <button type="button" className="hp-button line" onClick={entries.hoaCampaign}>
                      See the campaign as Owner
                    </button>
                  </li>
                  <li>
                    <h3>Construction bid package</h3>
                    <p>Nine fictional documents that disagree, a blocker to resolve, then a multi-day crew job.</p>
                    <button type="button" className="hp-button navy" onClick={entries.construction}>
                      Open the construction package
                    </button>
                  </li>
                </ul>
              </div>
            </section>

            <section id="operations" className="hp-section alt">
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

            <section id="platform" className="hp-section">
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
                        <Icon icon={item.icon} />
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
                <img
                  className="hp-shot"
                  src={screen('reader')}
                  loading="lazy"
                  alt="A customer email with the measurements highlighted, the extracted values beside it and the gaps listed"
                />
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
                <img
                  className="hp-phone"
                  src={screen('field')}
                  width="780"
                  height="1560"
                  loading="lazy"
                  alt="The field view on a phone"
                />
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
