import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { progressOf } from '../../domain/checklist';
import { shortfalls } from '../../domain/completion';
import { dateTime, day, hoursBetween, money } from '../../domain/format';
import { actualHours, jobCosts } from '../../domain/reports';
import { STAGE_INFO } from '../../domain/stages';
import type { Job } from '../../domain/types';
import { ForemanCrewTime, ProgressForm, TimeEntries } from '../../features/jobs/panels/FieldPanels';
import { EvidenceList } from '../../features/jobs/panels/InspectionPanel';
import { Shortfalls } from '../../features/jobs/panels/Shortfalls';
import { Facts } from '../../features/shell/Common';
import { act } from '../../features/shell/ui';
import { useActorId, useCan, useData, useHerOpsStore } from '../../stores/useHerOpsStore';
import { Sheet } from '../MobileScreen';
import { openDemoSheet } from '../ui';

import { JobFrame } from './JobFrame';
import { ContinueAs, Step, Waiting } from './common';

const EmployeeStep: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const me = useActorId();
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);
  const entries = data.timeEntries.filter((entry) => entry.jobId === job.id && entry.userId === me);
  const clockedIn = entries.find((entry) => !entry.clockOut);
  const early = !clockedIn && data.now.slice(0, 10) < (job.schedule?.date ?? '');
  const hours = entries.reduce((sum, e) => sum + (e.clockOut ? hoursBetween(e.clockIn, e.clockOut) : 0), 0);
  const working = job.stage === 'in_progress';
  return (
    <JobFrame
      job={job}
      footer={
        <>
          {clockedIn ? (
            <IonButton
              expand="block"
              color="danger"
              onClick={() => act({ type: 'clockOut', jobId: job.id }, 'Clocked out.')}
            >
              Clock out
            </IonButton>
          ) : (
            <IonButton
              expand="block"
              color="success"
              disabled={early}
              onClick={() => act({ type: 'clockIn', jobId: job.id }, 'Clocked in.')}
            >
              Clock in
            </IonButton>
          )}
          {working && (
            <IonButton
              expand="block"
              onClick={() => act({ type: 'submitWork', jobId: job.id, note }, 'Submitted for review.')}
            >
              Submit work
            </IonButton>
          )}
        </>
      }
    >
      {job.returnNote && <p className="warning">Returned by the reviewer: {job.returnNote}</p>}
      <Step title={clockedIn ? 'You are clocked in' : 'Your shift'} testId="field">
        <p>
          {job.address}
          <br />
          <span className="muted">
            {clockedIn ? `Since ${dateTime(clockedIn.clockIn)}` : `Now ${dateTime(data.now)}`}
            {hours > 0 ? ` · ${hours} h recorded` : ''}
          </span>
        </p>
        {early && (
          <p className="hint">
            Clock-in opens {day(job.schedule!.date)} at the work site.{' '}
            <button type="button" className="m-link" onClick={openDemoSheet}>
              Demo shortcuts
            </button>
          </p>
        )}
        <ul className="m-tasks">
          {job.scope.map((line) => (
            <li key={line}>{line}</li>
          ))}
          <li>{job.request.instructions}</li>
          {job.inspection?.conditions && <li>Site: {job.inspection.conditions}</li>}
        </ul>
        {working && (
          <IonButton expand="block" fill="outline" onClick={() => setOpen(true)}>
            Add progress
          </IonButton>
        )}
      </Step>
      <Sheet title="Add progress" open={open} onClose={() => setOpen(false)}>
        <ProgressForm job={job} note={note} setNote={setNote} />
      </Sheet>
    </JobFrame>
  );
};

/** Dispatched and on-site work. The crew clocks and reports; the office watches. */
export const FieldStep: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const data = useData();
  const [open, setOpen] = useState(false);
  if (role === 'employee') return <EmployeeStep job={job} />;
  return (
    <JobFrame job={job} footer={<ContinueAs role="employee" />}>
      <Step title={STAGE_INFO[job.stage].label} testId="field">
        <Facts
          items={[
            ['Progress', `${progressOf(job)}%`],
            ['Hours recorded', actualHours(data, job.id)],
            ['Loads', `${job.actualLoads ?? 0} of ${job.estimate?.loads}`],
          ]}
        />
        {role === 'foreman' && job.stage === 'in_progress' ? (
          <IonButton expand="block" fill="outline" onClick={() => setOpen(true)}>
            Add crew time
          </IonButton>
        ) : (
          <Waiting role="employee" />
        )}
      </Step>
      <Sheet title="Crew time" open={open} onClose={() => setOpen(false)}>
        <ForemanCrewTime job={job} />
      </Sheet>
    </JobFrame>
  );
};

export const SubmittedStep: React.FC<{ job: Job }> = ({ job }) => {
  const seesMoney = useCan('data.finance', job.companyId);
  const role = useHerOpsStore((state) => state.role);
  const data = useData();
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState('');
  const [sheet, setSheet] = useState<'return' | 'accept' | null>(null);
  const costs = jobCosts(data, job);
  const reviewer = role === 'owner' || role === 'foreman';
  // A short record cannot simply be approved, so the screen offers what can be done instead.
  const short = shortfalls(data, job).length > 0;
  const approve = (override?: string) =>
    act(
      { type: 'approveCompletion', jobId: job.id, comment: override ? '' : comment, override },
      'Completion approved.',
    );
  return (
    <JobFrame
      job={job}
      footer={
        !reviewer ? (
          <ContinueAs role="foreman" />
        ) : short && role === 'foreman' ? (
          <IonButton expand="block" color="danger" onClick={() => setSheet('return')}>
            Return for correction
          </IonButton>
        ) : (
          <>
            <IonButton fill="outline" onClick={() => setSheet('return')}>
              Return…
            </IonButton>
            {short ? (
              <IonButton expand="block" onClick={() => setSheet('accept')}>
                Accept shortfall…
              </IonButton>
            ) : (
              <IonButton expand="block" color="success" onClick={() => approve()}>
                Approve completion
              </IonButton>
            )}
          </>
        )
      }
    >
      <Step title="Completion review" testId="completion">
        {short && <Shortfalls job={job} />}
        {job.submission?.note && <p>Crew note: {job.submission.note}</p>}
        {costs && (
          <Facts
            items={[
              ['Hours', `${costs.actualHours} of ${costs.estimatedHours}`],
              ['Loads', `${job.actualLoads ?? 0} of ${job.estimate?.loads}`],
              ...(seesMoney
                ? ([['Contingency left', costs.profitCents === null ? 'Unknown' : money(costs.profitCents)]] as [
                    string,
                    string,
                  ][])
                : []),
            ]}
          />
        )}
        {costs && seesMoney && (
          <p className="hint">Contingency left assumes equipment, materials and mobilization as estimated.</p>
        )}
        <EvidenceList job={job} />
        {!short && <Shortfalls job={job} />}
        {!reviewer && <Waiting role="foreman" />}
      </Step>
      <Sheet title="Return for correction" open={sheet === 'return'} onClose={() => setSheet(null)}>
        <label className="field">
          Review comment (required to return work)
          <input type="text" value={comment} onChange={(event) => setComment(event.target.value)} />
        </label>
        <IonButton
          color="danger"
          expand="block"
          fill="outline"
          onClick={() => {
            if (act({ type: 'returnWork', jobId: job.id, comment }, 'Returned to the crew.')) setSheet(null);
          }}
        >
          Return for correction
        </IonButton>
      </Sheet>
      <Sheet title="Accept shortfall" open={sheet === 'accept'} onClose={() => setSheet(null)}>
        <label className="field">
          Reason for accepting the shortfall
          <input type="text" value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <p className="hint">The reason is kept in the job history.</p>
        <IonButton
          expand="block"
          onClick={() => {
            if (approve(reason)) setSheet(null);
          }}
        >
          Accept and approve
        </IonButton>
      </Sheet>
    </JobFrame>
  );
};

/** Once field work is in, the crew (and after review the foreman) has nothing left to do. */
export const OfficeStep: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const me = useActorId();
  const next = STAGE_INFO[job.stage].role;
  return (
    <JobFrame job={job} footer={next ? <ContinueAs role={next} /> : undefined}>
      <Step title={STAGE_INFO[job.stage].label} testId="office">
        <p>The field work is in. Review and invoicing continue in the office.</p>
        {role === 'employee' && <TimeEntries job={job} userId={me} />}
        {next && <Waiting role={next} />}
      </Step>
    </JobFrame>
  );
};
