import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { day } from '../../../domain/format';
import type { EvidenceCategory, Job } from '../../../domain/types';
import {
  assignmentsOf,
  awaitingVerification,
  currentReport,
  hoursOnDay,
  jobProgress,
  outstandingOf,
  reportFlags,
} from '../../../domain/work';
import { useActorId, useCan, useData } from '../../../stores/useHerOpsStore';
import { Facts } from '../../shell/Common';
import { userName } from '../../shell/names';
import { act } from '../../shell/ui';

import { Checklist } from './Checklist';
import { CrewRoster, IssueLog } from './CrewRoster';
import { EvidenceList } from './InspectionPanel';

const CATEGORIES: Record<EvidenceCategory, { label: string; image: string }> = {
  Before: { label: 'Before work', image: 'site' },
  Progress: { label: 'Work in progress', image: 'trench' },
  Finished: { label: 'Finished grade', image: 'grade' },
  Issue: { label: 'Issue on site', image: 'trench' },
  Other: { label: 'Other', image: 'site' },
};

/** One Add Photo button with a category. Sample illustrations stand in for camera photos. */
export const PhotoControl: React.FC<{ job: Job }> = ({ job }) => {
  const [category, setCategory] = useState<EvidenceCategory>('Progress');
  return (
    <div className="fields">
      <label className="field">
        Photo type
        <select value={category} onChange={(event) => setCategory(event.target.value as EvidenceCategory)}>
          {(Object.keys(CATEGORIES) as EvidenceCategory[]).map((key) => (
            <option key={key} value={key}>
              {key}
            </option>
          ))}
        </select>
      </label>
      <IonButton
        fill="outline"
        onClick={() =>
          act(
            {
              type: 'addEvidence',
              jobId: job.id,
              label: CATEGORIES[category].label,
              image: CATEGORIES[category].image,
              category,
            },
            'Sample photo added.',
          )
        }
      >
        Add photo
      </IonButton>
    </div>
  );
};

/** What the signed-in employee is assigned, and the form for reporting what they actually did. */
export const MyWork: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const me = useActorId();
  const today = data.now.slice(0, 10);
  const mine = assignmentsOf(data, job).filter((item) => item.userId === me);
  const next = mine.find((item) => item.date <= today && !currentReport(data, item));
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [issue, setIssue] = useState('');
  const [undone, setUndone] = useState<string[]>([]);
  const openTasks = job.checklist.filter((item) => item.required && !item.done);
  const counted = next?.unit === 'loads';
  return (
    <div data-testid="my-work">
      {mine.length === 0 && <p className="muted">You have no assignment on this job.</p>}
      {mine.length > 0 && (
        <details className="history" data-testid="my-history">
          <summary>Assignment history ({mine.length})</summary>
          <ul className="rows">
            {mine.map((item) => {
              const report = currentReport(data, item);
              return (
                <li key={item.id}>
                  <div className="row">
                    <div>
                      <strong>{day(item.date)}</strong>
                      <small>
                        {item.unit === 'loads'
                          ? `${item.targetQuantity} loads assigned`
                          : 'Complete the required tasks'}
                        {report && item.unit === 'loads' ? ` · ${report.quantity} reported` : ''}
                      </small>
                      {item.unit === 'loads' && (
                        <small data-testid="my-progress">
                          Progress: {report ? report.quantity : 0} of {item.targetQuantity} loads (
                          {Math.round(((report ? report.quantity : 0) / Math.max(1, item.targetQuantity)) * 100)}%) ·
                          Hours worked: {hoursOnDay(data, job.id, me, item.date)}
                        </small>
                      )}
                    </div>
                    <span className={report?.status === 'verified' ? 'badge ok' : 'badge'}>
                      {report
                        ? report.status === 'verified'
                          ? 'Verified'
                          : 'Waiting for the Foreman'
                        : 'Not reported'}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {next ? (
        <>
          <div className="fields" style={{ marginTop: 12 }}>
            {counted && (
              <label className="field">
                Loads completed
                <input type="number" min="0" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
                <small data-testid="remaining-preview">
                  {quantity === ''
                    ? `Assigned ${next.targetQuantity} loads`
                    : `${Math.max(0, next.targetQuantity - Number(quantity))} of ${next.targetQuantity} loads would remain`}
                </small>
              </label>
            )}
            {counted && data.guidedDemo && (
              <div className="field wide buttons" data-testid="demo-paths">
                <IonButton fill="outline" className="small" onClick={() => setQuantity(String(next.targetQuantity))}>
                  Demo: quota met ({next.targetQuantity})
                </IonButton>
                <IonButton
                  fill="outline"
                  className="small"
                  onClick={() =>
                    setQuantity(
                      String(Math.max(0, next.targetQuantity - Math.max(1, Math.round(next.targetQuantity / 6)))),
                    )
                  }
                >
                  Demo: quota missed (
                  {Math.max(0, next.targetQuantity - Math.max(1, Math.round(next.targetQuantity / 6)))})
                </IonButton>
              </div>
            )}
            <label className="field wide">
              Note for the Foreman
              <input type="text" value={note} onChange={(event) => setNote(event.target.value)} />
            </label>
            {openTasks.length > 0 && (
              <fieldset className="field wide" style={{ border: 0, padding: 0 }}>
                <legend className="muted">Tasks not finished today (optional)</legend>
                {openTasks.map((item) => (
                  <label key={item.id} style={{ display: 'block' }}>
                    <input
                      type="checkbox"
                      checked={undone.includes(item.id)}
                      onChange={() =>
                        setUndone((list) =>
                          list.includes(item.id) ? list.filter((id) => id !== item.id) : [...list, item.id],
                        )
                      }
                    />{' '}
                    {item.label}
                  </label>
                ))}
              </fieldset>
            )}
            <label className="field wide">
              Report an issue (optional)
              <input type="text" value={issue} onChange={(event) => setIssue(event.target.value)} />
            </label>
          </div>
          <h3 style={{ fontSize: '0.95rem' }}>Photos (sample illustrations)</h3>
          <EvidenceList job={job} />
          <PhotoControl job={job} />
          <Checklist job={job} />
          <IonButton
            className="pinned"
            onClick={() => {
              const sent = act(
                {
                  type: 'submitWorkReport',
                  jobId: job.id,
                  date: next.date,
                  quantity: counted ? Number(quantity) : 0,
                  note,
                  issue,
                  // A task ticked here and finished afterwards is no longer open, so it is not sent.
                  incompleteTasks: undone.filter((id) => openTasks.some((task) => task.id === id)),
                },
                'Work report submitted.',
              );
              if (sent) {
                setQuantity('');
                setNote('');
                setIssue('');
                setUndone([]);
              }
            }}
          >
            Submit work report
          </IonButton>
        </>
      ) : (
        <>
          <PhotoControl job={job} />
          <Checklist job={job} />
          <p className="muted">Nothing to report right now.</p>
        </>
      )}
    </div>
  );
};

/** Where the job stands, and each report waiting for the Foreman. */
export const ReportsReview: React.FC<{ job: Job; compact?: boolean }> = ({ job, compact }) => {
  const data = useData();
  const canReview = useCan('act.completionReview', job.companyId);
  const [comment, setComment] = useState('');
  const left = outstandingOf(data, job);
  const waiting = awaitingVerification(data, job);
  return (
    <div data-testid="reports">
      <Facts
        items={[
          ...(left.unit === 'loads'
            ? ([
                ['Verified loads', `${left.verified} of ${left.target}`],
                ['Outstanding loads', String(left.remaining)],
              ] as [string, string][])
            : []),
          ['Open required tasks', String(left.openItems.length)],
          ['Job progress', `${jobProgress(data, job)}%`],
        ]}
      />
      {compact && waiting.length === 0 ? null : (
        <h3 style={{ fontSize: '0.95rem' }}>Reports waiting for review ({waiting.length})</h3>
      )}
      {waiting.length === 0 ? (
        compact ? null : (
          <p className="muted">No reports are waiting.</p>
        )
      ) : (
        <ul className="rows">
          {waiting.map((item) => {
            const name = userName(data, item.userId);
            const flags = reportFlags(data, item);
            const key = { jobId: job.id, userId: item.userId, date: item.date };
            return (
              <li key={item.id}>
                <div className="row">
                  <div>
                    <strong>
                      {name} · {day(item.date)}
                      {data.assignments.find((a) => a.id === item.assignmentId)?.unit === 'loads'
                        ? ` · ${item.quantity} loads`
                        : ''}
                    </strong>
                    {item.note && <small>{item.note}</small>}
                    {item.issue && <small>Issue: {item.issue}</small>}
                    {flags.length > 0 && <small>Flags: {flags.join('; ')}</small>}
                  </div>
                  {canReview && (
                    <div className="buttons">
                      <IonButton
                        className="small"
                        color="success"
                        aria-label={`Verify ${name} ${item.date}`}
                        onClick={() => act({ type: 'verifyWorkReport', ...key, comment }, 'Report verified.')}
                      >
                        Verify
                      </IonButton>
                      <IonButton
                        className="small"
                        fill="outline"
                        color="danger"
                        aria-label={`Return ${name} ${item.date}`}
                        onClick={() => act({ type: 'returnWorkReport', ...key, comment }, 'Report returned.')}
                      >
                        Return
                      </IonButton>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {canReview && waiting.length > 0 && (
        <label className="field wide">
          Comment (required to return a report)
          <input type="text" value={comment} onChange={(event) => setComment(event.target.value)} />
        </label>
      )}
      {!compact && <CrewRoster job={job} />}
      {!compact && <IssueLog job={job} />}
    </div>
  );
};
