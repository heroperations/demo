import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { shortfalls } from '../../domain/completion';
import { dateTime, day, hoursBetween, money } from '../../domain/format';
import { guideFor } from '../../domain/guide';
import { actualHours, jobCosts } from '../../domain/reports';
import { STAGE_INFO } from '../../domain/stages';
import type { Job } from '../../domain/types';
import { ForemanCrewTime, TimeEntries } from '../../features/jobs/panels/FieldPanels';
import { CloseJob, FollowUp } from '../../features/jobs/panels/OwnerWork';
import { QuotaCard } from '../../features/jobs/panels/Quota';
import { Shortfalls } from '../../features/jobs/panels/Shortfalls';
import { MyWork, ReportsReview } from '../../features/jobs/panels/WorkReports';
import { Facts } from '../../features/shell/Common';
import { ShiftControls } from '../../features/shell/GuideBar';
import { act } from '../../features/shell/ui';
import { useActorId, useCan, useData, useHerOpsStore } from '../../stores/useHerOpsStore';
import { Sheet } from '../MobileScreen';

import { JobFrame } from './JobFrame';
import { ContinueAs, Step } from './common';

const EmployeeStep: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const me = useActorId();
  const [open, setOpen] = useState(false);
  const entries = data.timeEntries.filter((entry) => entry.jobId === job.id && entry.userId === me);
  const clockedIn = entries.find((entry) => !entry.clockOut);
  const early = !clockedIn && data.now.slice(0, 10) < (job.schedule?.date ?? '');
  const hours = entries.reduce((sum, e) => sum + (e.clockOut ? hoursBetween(e.clockIn, e.clockOut) : 0), 0);
  const working = job.stage === 'in_progress';
  const step = guideFor(data, job);
  return (
    <JobFrame
      job={job}
      footer={
        <>
          {!clockedIn && step.role && step.role !== 'employee' ? (
            <ContinueAs role={step.role} />
          ) : clockedIn ? (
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
        </>
      }
    >
      <QuotaCard job={job} />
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
            Clock-in opens {day(job.schedule!.date)} at the work site.
            <span className="buttons">
              <ShiftControls job={job} />
            </span>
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
            Report work
          </IonButton>
        )}
      </Step>
      <Sheet title="Work report" open={open} onClose={() => setOpen(false)}>
        <MyWork job={job} />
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
  const guide = guideFor(data, job);
  const nextRole = guide.role;
  return (
    <JobFrame job={job} footer={nextRole && nextRole !== role ? <ContinueAs role={nextRole} /> : undefined}>
      <Step title={STAGE_INFO[job.stage].label} testId="field">
        {guide.why && <p className="hint">{guide.why}</p>}
        <Facts items={[['Hours recorded', actualHours(data, job.id)]]} />
        {job.stage === 'in_progress' && <ReportsReview job={job} />}
        {role === 'foreman' && job.stage === 'in_progress' && (
          <IonButton expand="block" fill="outline" onClick={() => setOpen(true)}>
            Add crew time
          </IonButton>
        )}
        {role === 'owner' && job.stage === 'in_progress' && (
          <>
            <FollowUp job={job} />
            <CloseJob job={job} />
          </>
        )}
      </Step>
      <Sheet title="Crew time" open={open} onClose={() => setOpen(false)}>
        <ForemanCrewTime job={job} />
      </Sheet>
    </JobFrame>
  );
};

/** Everything is verified. Management closes the job. */
export const SubmittedStep: React.FC<{ job: Job }> = ({ job }) => {
  const seesMoney = useCan('data.finance', job.companyId);
  const role = useHerOpsStore((state) => state.role);
  const data = useData();
  const costs = jobCosts(data, job);
  return (
    <JobFrame
      job={job}
      footer={
        role === 'owner' ? (
          <IonButton
            expand="block"
            color="success"
            onClick={() => act({ type: 'closeJob', jobId: job.id, comment: '' }, 'Job closed.')}
          >
            Close job
          </IonButton>
        ) : (
          <ContinueAs role="owner" />
        )
      }
    >
      <Step title="Ready to close" testId="completion">
        <ReportsReview job={job} compact />
        {costs && (
          <Facts
            items={[
              ['Hours', `${costs.actualHours} of ${costs.estimatedHours}`],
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
        {shortfalls(data, job).length > 0 && <Shortfalls job={job} />}
      </Step>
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
      </Step>
    </JobFrame>
  );
};
