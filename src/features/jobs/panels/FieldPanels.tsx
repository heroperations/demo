import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { PERSONA } from '../../../data/catalog';
import { dateTime, hoursBetween, money } from '../../../domain/format';
import { actualHours, jobCosts } from '../../../domain/reports';
import type { Job } from '../../../domain/types';
import { useActorId, useCan, useData, useHerOpsStore } from '../../../stores/useHerOpsStore';
import { Facts, NeedsRole, Panel } from '../../shell/Common';
import { userName } from '../../shell/names';
import { act } from '../../shell/ui';

import { EvidenceList, EvidencePicker } from './InspectionPanel';
import { Shortfalls } from './Shortfalls';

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

/** Progress, loads and photos for the day. The note also travels with the submitted work. */
export const ProgressForm: React.FC<{ job: Job; note: string; setNote: (note: string) => void }> = ({
  job,
  note,
  setNote,
}) => {
  const today = useHerOpsStore((state) => state.data.now.slice(0, 10));
  const [percent, setPercent] = useState(String(job.progress));
  const [loads, setLoads] = useState(String(job.loadLog?.[today] ?? ''));
  return (
    <>
      <div className="fields" style={{ marginTop: 12 }}>
        <label className="field">
          Progress (%)
          <input type="number" min="0" max="100" value={percent} onChange={(e) => setPercent(e.target.value)} />
        </label>
        <label className="field">
          Loads hauled today
          <input type="number" min="0" value={loads} onChange={(e) => setLoads(e.target.value)} />
        </label>
        <label className="field wide">
          Progress note
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <div className="buttons">
        <IonButton
          fill="outline"
          onClick={() => {
            const saved = act(
              { type: 'updateProgress', jobId: job.id, percent: Number(percent), note },
              'Progress saved.',
            );
            if (saved && loads.trim()) {
              act({ type: 'recordLoads', jobId: job.id, loads: Number(loads) }, 'Progress and loads saved.');
            }
          }}
        >
          Save progress
        </IonButton>
      </div>
      <h3 style={{ fontSize: '0.95rem' }}>Photo evidence (sample illustrations)</h3>
      <EvidenceList job={job} />
      <EvidencePicker job={job} />
      <p className="muted">
        Progress saved: {job.progress}%. Loads so far: {job.actualLoads ?? 0} of {job.estimate?.loads} planned.
      </p>
    </>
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
  const [note, setNote] = useState('');

  return (
    <>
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
      {job.stage === 'in_progress' && (
        <>
          <ProgressForm job={job} note={note} setNote={setNote} />
          <IonButton
            className="pinned"
            onClick={() => act({ type: 'submitWork', jobId: job.id, note }, 'Submitted for review.')}
          >
            Submit completed work
          </IonButton>
        </>
      )}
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
          <ForemanCrewTime job={job} />
        ) : (
          <NeedsRole roles={['employee']} what="Clocking in" />
        ))}
      {(role === 'owner' || role === 'accounting') && (
        <>
          <p>
            Progress {job.progress}% · {actualHours(data, job.id)} hours recorded.
          </p>
          <NeedsRole roles={['employee']} what="Field work" />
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
          ['Loads recorded', `${job.actualLoads ?? 0} of ${job.estimate?.loads}`],
        ]}
      />
      {job.completion?.override && (
        <p className="warning">Shortfall accepted by the Owner: {job.completion.override}</p>
      )}
      {seesMoney && (
        <p className="hint">
          Hours and loads come from field records. Equipment, materials and mobilization ({money(costs.assumedCents)})
          are not recorded and are assumed from the estimate.
        </p>
      )}
    </>
  );
};

export const CompletionPanel: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const [comment, setComment] = useState('');
  const [override, setOverride] = useState('');
  return (
    <Panel title="Completion review" action testId="completion">
      {job.submission?.note && <p>Crew note: {job.submission.note}</p>}
      <CostComparison job={job} />
      <TimeEntries job={job} />
      <EvidenceList job={job} />
      <Shortfalls job={job} reason={override} setReason={setOverride} />
      {role === 'owner' || role === 'foreman' ? (
        <>
          <div className="fields" style={{ marginTop: 12 }}>
            <label className="field wide">
              Review comment (required to return work)
              <input type="text" value={comment} onChange={(e) => setComment(e.target.value)} />
            </label>
          </div>
          <div className="buttons pinned">
            <IonButton
              color="success"
              onClick={() =>
                act({ type: 'approveCompletion', jobId: job.id, comment, override }, 'Completion approved.')
              }
            >
              Approve completion
            </IonButton>
            <IonButton
              color="danger"
              fill="outline"
              onClick={() => act({ type: 'returnWork', jobId: job.id, comment }, 'Returned to the crew.')}
            >
              Return for correction
            </IonButton>
          </div>
        </>
      ) : (
        <NeedsRole roles={['foreman', 'owner']} what="Completion review" />
      )}
    </Panel>
  );
};
