import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { PERSONA } from '../../../data/catalog';
import { dateTime, hoursBetween, money } from '../../../domain/format';
import { actualHours, jobCosts } from '../../../domain/reports';
import type { Job } from '../../../domain/types';
import { jobProgress, verifiedQuantity } from '../../../domain/work';
import { useActorId, useCan, useData, useHerOpsStore } from '../../../stores/useHerOpsStore';
import { Facts, NeedsRole, Panel } from '../../shell/Common';
import { userName } from '../../shell/names';
import { act } from '../../shell/ui';

import { EvidenceList } from './InspectionPanel';
import { CloseJob, FollowUp } from './OwnerWork';
import { QuotaCard } from './Quota';
import { MyWork, ReportsReview } from './WorkReports';

export const TimeEntries: React.FC<{ job: Job; userId?: string }> = ({ job, userId }) => {
  const data = useData();
  const entries = data.timeEntries.filter((e) => e.jobId === job.id && (!userId || e.userId === userId));
  if (entries.length === 0) return <p className="muted">No time recorded yet.</p>;
  return (
    <ul className="rows" data-testid="time-entries">
      {entries.map((entry) => (
        <li key={entry.id}>
          <div className="row">
            <div>
              <strong>{userName(data, entry.userId)}</strong>
              <small>
                {dateTime(entry.clockIn)} → {entry.clockOut ? dateTime(entry.clockOut) : 'still clocked in'}
                {entry.enteredById !== entry.userId ? ` · entered by ${userName(data, entry.enteredById)}` : ''}
              </small>
            </div>
            <span className="badge">
              {entry.clockOut ? `${hoursBetween(entry.clockIn, entry.clockOut)} h` : 'Active'}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
};

const EmployeeField: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const me = useActorId();
  const setEmployee = useHerOpsStore((state) => state.setEmployee);
  const crew = job.dispatch?.employeeIds ?? [];
  const open = data.timeEntries.find((e) => e.jobId === job.id && e.userId === me && !e.clockOut);
  const workDay = job.schedule?.date ?? '';
  const early = !open && data.now.slice(0, 10) < workDay;

  return (
    <>
      <QuotaCard job={job} />
      {crew.length > 1 && (
        <label className="field">
          Demo: viewing as
          <select value={me} onChange={(e) => setEmployee(e.target.value)}>
            {crew.map((id) => (
              <option key={id} value={id}>
                {userName(data, id)}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="muted">Now: {dateTime(data.now)}</p>
      <div className="buttons">
        {open ? (
          <IonButton
            className="clock"
            color="danger"
            onClick={() => act({ type: 'clockOut', jobId: job.id }, 'Clocked out.')}
          >
            Clock out
          </IonButton>
        ) : (
          <IonButton
            className="clock"
            color="success"
            disabled={early}
            onClick={() => act({ type: 'clockIn', jobId: job.id }, 'Clocked in.')}
          >
            Clock in
          </IonButton>
        )}
      </div>
      {early && <p className="hint">Clock-in opens on the scheduled work day.</p>}
      <h3 style={{ fontSize: '0.95rem' }}>Today&rsquo;s instructions</h3>
      <ul style={{ paddingLeft: 18 }}>
        {job.scope.map((line) => (
          <li key={line}>{line}</li>
        ))}
        <li>{job.request.instructions}</li>
        {job.inspection?.conditions && <li>Site: {job.inspection.conditions}</li>}
      </ul>
      <h3 style={{ fontSize: '0.95rem' }}>My time on this job</h3>
      <TimeEntries job={job} userId={me} />
      {job.stage === 'in_progress' && <MyWork job={job} />}
    </>
  );
};

export const ForemanCrewTime: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const crew = job.dispatch?.employeeIds ?? [];
  const [userId, setUserId] = useState(crew.find((id) => id !== PERSONA.employee) ?? crew[0] ?? '');
  const [hours, setHours] = useState('8');
  return (
    <>
      <h3 style={{ fontSize: '0.95rem' }}>Crew time</h3>
      <TimeEntries job={job} />
      <div className="fields" style={{ marginTop: 12 }}>
        <label className="field">
          Crew member
          <select value={userId} onChange={(e) => setUserId(e.target.value)}>
            {crew.map((id) => (
              <option key={id} value={id}>
                {userName(data, id)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Hours
          <input
            type="number"
            min="0.25"
            max="14"
            step="0.25"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
          />
        </label>
      </div>
      <IonButton
        fill="outline"
        onClick={() => act({ type: 'addCrewTime', jobId: job.id, userId, hours: Number(hours) }, 'Crew time added.')}
      >
        Add crew time
      </IonButton>
    </>
  );
};

export const FieldPanel: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const data = useData();
  const [reason, setReason] = useState('');
  return (
    <Panel title="Field execution" action testId="field">
      {job.returnNote && <p className="hint">Returned by the reviewer: {job.returnNote}</p>}
      {role === 'employee' && <EmployeeField job={job} />}
      {role === 'foreman' &&
        (job.stage === 'in_progress' ? (
          <>
            <ReportsReview job={job} />
            <ForemanCrewTime job={job} />
          </>
        ) : (
          <NeedsRole roles={['employee']} what="Clocking in" />
        ))}
      {(role === 'owner' || role === 'accounting') && (
        <>
          <p>
            Progress {jobProgress(data, job)}% · {actualHours(data, job.id)} hours recorded.
          </p>
          {job.stage === 'in_progress' && <ReportsReview job={job} />}
          <NeedsRole roles={['employee']} what="Field work" />
        </>
      )}
      {role === 'owner' && job.stage === 'in_progress' && (
        <>
          <FollowUp job={job} />
          <CloseJob job={job} />
        </>
      )}
      {role === 'owner' && job.stage === 'dispatched' && (
        <div style={{ marginTop: 14 }}>
          <div className="fields">
            <label className="field wide">
              Need to change scope or price? Reason for revision
              <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          </div>
          <IonButton
            fill="outline"
            color="danger"
            onClick={() => act({ type: 'openRevision', jobId: job.id, reason }, 'Revision opened. Crew released.')}
          >
            Open revision
          </IonButton>
        </div>
      )}
    </Panel>
  );
};

export const CostComparison: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const seesMoney = useCan('data.finance', job.companyId);
  const costs = jobCosts(data, job);
  if (!costs) return null;
  const known = (cents: number | null) => (cents === null ? 'Unknown' : money(cents));
  return (
    <>
      <Facts
        items={[
          ['Estimated hours', costs.estimatedHours],
          ['Recorded hours', costs.actualHours],
          ...(seesMoney
            ? ([
                ['Approved price', money(costs.estimatedCents)],
                ['Cost, recorded plus assumed', known(costs.actualCents)],
                ['Contingency left', known(costs.profitCents)],
              ] as [string, string][])
            : []),
          ['Loads verified', `${verifiedQuantity(data, job)} of ${job.estimate?.loads}`],
        ]}
      />
      {job.completion?.override && <p className="warning">Closed early by the Owner: {job.completion.override}</p>}
      {seesMoney && (
        <p className="hint">
          Hours and loads come from field records. Equipment, materials and mobilization ({money(costs.assumedCents)})
          are not recorded and are assumed from the estimate.
        </p>
      )}
    </>
  );
};

/** Everything is verified. Management closes the job; nobody else has a step here. */
export const CompletionPanel: React.FC<{ job: Job }> = ({ job }) => (
  <Panel title="Ready to close" action testId="completion">
    <ReportsReview job={job} />
    <CostComparison job={job} />
    <TimeEntries job={job} />
    <EvidenceList job={job} />
    <CloseJob job={job} />
  </Panel>
);
