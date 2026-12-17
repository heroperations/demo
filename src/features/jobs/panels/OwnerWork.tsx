import { IonButton } from '@ionic/react';
import { useState } from 'react';

import type { Job } from '../../../domain/types';
import { assignmentsOf, currentReport, outstandingOf } from '../../../domain/work';
import { useCan, useData } from '../../../stores/useHerOpsStore';
import { act } from '../../shell/ui';

import { Shortfalls } from './Shortfalls';
import { AssignmentHistory, TargetAdjust, Workload } from './TargetAdjust';

/** The Owner's view of who is assigned, how much, and what has changed. */
const Assignments: React.FC<{ job: Job }> = ({ job }) => (
  <>
    <Workload job={job} />
    <TargetAdjust job={job} />
    <Reassign job={job} />
    <AssignmentHistory job={job} />
  </>
);

/** Management schedules whatever is still outstanding, with the same or different people. */
export const FollowUp: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const allowed = useCan('act.assign', job.companyId);
  const left = outstandingOf(data, job);
  const [date, setDate] = useState(data.now.slice(0, 10));
  const [quantity, setQuantity] = useState(String(left.remaining));
  const [chosen, setChosen] = useState<string[]>([]);
  if (!allowed) return null;
  if (left.remaining === 0 && left.openItems.length === 0) return <Assignments job={job} />;
  const crew = data.users.filter((user) => user.role === 'employee' && !user.driver);
  const toggle = (id: string) =>
    setChosen((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
  return (
    <>
      <Assignments job={job} />
      <div data-testid="follow-up">
        <h3 style={{ fontSize: '0.95rem' }}>Assign more work</h3>
        <div className="fields">
          <label className="field">
            Work date
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          {left.unit === 'loads' && (
            <label className="field">
              Loads to assign
              <input type="number" min="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
            </label>
          )}
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: '8px 0' }}>
          <legend className="muted">Who works</legend>
          {crew.map((user) => (
            <label key={user.id} style={{ display: 'block' }}>
              <input type="checkbox" checked={chosen.includes(user.id)} onChange={() => toggle(user.id)} /> {user.name}
              {user.available ? '' : ' (off)'}
            </label>
          ))}
        </fieldset>
        <IonButton
          fill="outline"
          onClick={() =>
            act(
              { type: 'assignFollowUp', jobId: job.id, date, userIds: chosen, targetQuantity: Number(quantity) || 0 },
              'Follow-up work assigned.',
            )
          }
        >
          Assign follow-up
        </IonButton>
      </div>
    </>
  );
};

/** Unreported assignments can move to another person or come off the schedule. */
const Reassign: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const [target, setTarget] = useState<Record<string, string>>({});
  const open = assignmentsOf(data, job).filter((item) => !currentReport(data, item));
  if (open.length === 0) return null;
  const crew = data.users.filter((user) => user.role === 'employee' && !user.driver);
  const name = (id: string) => crew.find((user) => user.id === id)?.name ?? id;
  return (
    <div data-testid="reassign">
      <h3 style={{ fontSize: '0.95rem' }}>Change who is assigned</h3>
      <ul className="rows">
        {open.map((item) => (
          <li key={item.id}>
            <div className="row">
              <div>
                <strong>
                  {name(item.userId)} · {item.date}
                </strong>
                <small>{item.unit === 'loads' ? `${item.targetQuantity} loads` : 'Required tasks'}</small>
              </div>
              <select
                aria-label={`Move ${name(item.userId)} ${item.date} to`}
                value={target[item.id] ?? ''}
                onChange={(event) => setTarget({ ...target, [item.id]: event.target.value })}
              >
                <option value="">Choose…</option>
                {crew
                  .filter((user) => user.id !== item.userId)
                  .map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name}
                    </option>
                  ))}
              </select>
              <IonButton
                className="small"
                fill="outline"
                aria-label={`Move ${name(item.userId)} ${item.date}`}
                onClick={() =>
                  act(
                    {
                      type: 'reassignWork',
                      jobId: job.id,
                      date: item.date,
                      fromUserId: item.userId,
                      toUserId: target[item.id],
                    },
                    'Assignment moved.',
                  )
                }
                disabled={!target[item.id]}
              >
                Move
              </IonButton>
              <IonButton
                className="small"
                fill="clear"
                color="danger"
                aria-label={`Remove ${name(item.userId)} ${item.date}`}
                onClick={() =>
                  act(
                    { type: 'reassignWork', jobId: job.id, date: item.date, fromUserId: item.userId },
                    'Assignment removed.',
                  )
                }
              >
                Remove
              </IonButton>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Final closure. Normal closure needs everything verified; closing early needs a written reason. */
export const CloseJob: React.FC<{ job: Job }> = ({ job }) => {
  const allowed = useCan('act.closeJob', job.companyId);
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState('');
  const early = job.stage === 'in_progress';
  return (
    <div data-testid="close-job">
      <h3 style={{ fontSize: '0.95rem' }}>Close the job</h3>
      <Shortfalls job={job} reason={reason} setReason={allowed && early ? setReason : undefined} />
      {allowed ? (
        <>
          <div className="fields">
            <label className="field wide">
              Closing comment
              <input type="text" value={comment} onChange={(event) => setComment(event.target.value)} />
            </label>
          </div>
          <IonButton
            color={early ? 'danger' : 'success'}
            onClick={() => act({ type: 'closeJob', jobId: job.id, comment, justification: reason }, 'Job closed.')}
          >
            {early ? 'Close early' : 'Close job'}
          </IonButton>
        </>
      ) : (
        <p className="hint">Only management closes a job.</p>
      )}
    </div>
  );
};
