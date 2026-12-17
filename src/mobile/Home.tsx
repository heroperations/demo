import { IonButton, IonItem, IonLabel, IonList, IonPage, useIonRouter } from '@ionic/react';

import { SCENARIO_JOB_ID } from '../data/requests';
import { day } from '../domain/format';
import { guideFor } from '../domain/guide';
import { ROLE_LABEL, visibleJobs } from '../domain/permissions';
import { STAGE_INFO, STAGES, stageIndex } from '../domain/stages';
import { QuotaCard } from '../features/jobs/panels/Quota';
import { customerName } from '../features/shell/names';
import { act } from '../features/shell/ui';
import { useActorId, useData, useHerOpsStore } from '../stores/useHerOpsStore';

import { MobileScreen } from './MobileScreen';
import OfficeHome from './lists/OfficeHome';
import { jobPath } from './ui';

/** Where the guided job stands, who has the next step, and the one button that moves it on. */
const Guide: React.FC = () => {
  const job = useHerOpsStore((state) => state.data.jobs.find((item) => item.id === SCENARIO_JOB_ID));
  const role = useHerOpsStore((state) => state.role);
  const setRole = useHerOpsStore((state) => state.setRole);
  const simulateRequest = useHerOpsStore((state) => state.simulateRequest);
  const router = useIonRouter();
  const data = useData();
  const step = job ? guideFor(data, job) : undefined;
  const owner = step?.role ?? undefined;
  const takeOver = owner && owner !== role ? owner : undefined;
  return (
    <div className="m-guide" data-testid="guide">
      <span>
        {job ? (
          <>
            <strong>
              {job.number} · step {stageIndex(job.stage) + 1} of {STAGES.length}
            </strong>
            <small>{step?.text}</small>
            {step?.why && <small>{step.why}</small>}
          </>
        ) : (
          'Guided demo'
        )}
      </span>
      <button
        type="button"
        className="guide-button primary"
        onClick={() => {
          simulateRequest();
          if (takeOver) setRole(takeOver);
          router.push(jobPath(SCENARIO_JOB_ID));
        }}
      >
        {!job ? 'Start guided demo' : takeOver ? `Continue as ${ROLE_LABEL[takeOver]}` : 'Continue'}
      </button>
    </div>
  );
};

/** What a crew member needs on arrival: where, when, what, and one button. */
const FieldHome: React.FC = () => {
  const data = useData();
  const me = useActorId();
  const router = useIonRouter();
  const open = visibleJobs(data.jobs, me, 'employee')
    .filter((job) => job.stage === 'dispatched' || job.stage === 'in_progress')
    .sort((a, b) => (a.schedule?.date ?? '').localeCompare(b.schedule?.date ?? ''));
  const [job, ...later] = open;
  if (!job) {
    return (
      <div className="page">
        <h1>No work assigned</h1>
        <p className="muted">A job appears here once it is dispatched to you.</p>
      </div>
    );
  }
  const date = job.schedule!.date;
  const today = data.now.slice(0, 10);
  const clockedIn = data.timeEntries.some((e) => e.jobId === job.id && e.userId === me && !e.clockOut);
  return (
    <div className="page">
      <QuotaCard job={job} />
      <section className="panel action" data-testid="assignment">
        <p className="m-when">
          {date <= today ? 'Today' : `Starts ${day(date)}`} at {job.schedule!.startTime}
        </p>
        <h1>{job.title}</h1>
        <p>{job.address}</p>
        <p className="muted">{job.scope[0]}</p>
        {clockedIn ? (
          <IonButton
            expand="block"
            color="danger"
            onClick={() => act({ type: 'clockOut', jobId: job.id }, 'Clocked out.')}
          >
            Clock out
          </IonButton>
        ) : date <= today ? (
          <IonButton
            expand="block"
            color="success"
            onClick={() => act({ type: 'clockIn', jobId: job.id }, 'Clocked in.')}
          >
            Clock in
          </IonButton>
        ) : (
          <IonButton expand="block" onClick={() => router.push(jobPath(job.id))}>
            View job
          </IonButton>
        )}
        {(clockedIn || date <= today) && (
          <IonButton expand="block" fill="clear" onClick={() => router.push(jobPath(job.id))}>
            Job details
          </IonButton>
        )}
      </section>
      {later.length > 0 && (
        <IonList className="m-rows">
          {later.map((item) => (
            <IonItem key={item.id} routerLink={jobPath(item.id)} detail>
              <IonLabel>
                <h2>{item.title}</h2>
                <p>
                  {item.schedule ? day(item.schedule.date) : STAGE_INFO[item.stage].label} · {customerName(data, item)}
                </p>
              </IonLabel>
            </IonItem>
          ))}
        </IonList>
      )}
    </div>
  );
};

const HomeScreen: React.FC = () => {
  const role = useHerOpsStore((state) => state.role);
  return (
    <IonPage>
      <MobileScreen title={role === 'employee' ? 'Today' : 'Home'}>
        {role === 'employee' ? (
          <FieldHome />
        ) : (
          <>
            <Guide />
            <div className="m-module">
              <OfficeHome />
            </div>
          </>
        )}
      </MobileScreen>
    </IonPage>
  );
};

export default HomeScreen;
