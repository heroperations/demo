import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { day } from '../../../domain/format';
import type { Job } from '../../../domain/types';
import { assignmentsOf, currentReport, historyOf, workloadOf } from '../../../domain/work';
import { useData } from '../../../stores/useHerOpsStore';
import { userName } from '../../shell/names';
import { act } from '../../shell/ui';

/** Planned, assigned, reported and verified loads for each work day, and what nobody is assigned yet. */
export const Workload: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const { days, unassigned } = workloadOf(data, job);
  if (days.length === 0) return null;
  return (
    <div data-testid="workload">
      <h3 style={{ fontSize: '0.95rem' }}>Workload by day</h3>
      <ul className="rows">
        {days.map((item) => (
          <li key={item.date}>
            <div className="row">
              <div>
                <strong>{day(item.date)}</strong>
                <small>
                  Planned {item.planned} · Assigned {item.assigned} · Reported {item.reported} · Verified{' '}
                  {item.verified}
                </small>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p className="muted">Not yet assigned: {unassigned} loads</p>
    </div>
  );
};

/** Management moves loads between the people on one day. The day's total stays the same. */
export const TargetAdjust: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const [values, setValues] = useState<Record<string, string>>({});
  const open = assignmentsOf(data, job).filter((item) => item.unit === 'loads' && !currentReport(data, item));
  const dates = [...new Set(open.map((item) => item.date))].filter(
    (date) => open.filter((item) => item.date === date).length > 1,
  );
  if (dates.length === 0) return null;
  return (
    <div data-testid="targets">
      <h3 style={{ fontSize: '0.95rem' }}>Adjust individual targets</h3>
      {dates.map((date) => {
        const items = open.filter((item) => item.date === date);
        const total = items.reduce((sum, item) => sum + item.targetQuantity, 0);
        return (
          <div key={date}>
            <p className="muted">
              {day(date)} · total {total} loads stays the same
            </p>
            <div className="fields">
              {items.map((item) => (
                <label key={item.id} className="field">
                  {userName(data, item.userId)} {date}
                  <input
                    type="number"
                    min="1"
                    value={values[item.id] ?? String(item.targetQuantity)}
                    onChange={(event) => setValues({ ...values, [item.id]: event.target.value })}
                  />
                </label>
              ))}
            </div>
            <IonButton
              className="small"
              fill="outline"
              aria-label={`Adjust targets for ${date}`}
              onClick={() =>
                act(
                  {
                    type: 'adjustTargets',
                    jobId: job.id,
                    date,
                    targets: items.map((item) => ({
                      userId: item.userId,
                      quantity: Number(values[item.id] ?? item.targetQuantity),
                    })),
                  },
                  'Targets adjusted.',
                )
              }
            >
              Adjust targets
            </IonButton>
          </div>
        );
      })}
    </div>
  );
};

/** Assignments that were moved or removed stay on the record. */
export const AssignmentHistory: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const past = historyOf(data, job).filter((item) => item.status !== 'active');
  const adjusted = assignmentsOf(data, job).filter((item) => item.originalTarget !== undefined);
  if (past.length === 0 && adjusted.length === 0) return null;
  return (
    <div data-testid="assignment-history">
      <h3 style={{ fontSize: '0.95rem' }}>Assignment history</h3>
      <ul className="rows">
        {past.map((item) => {
          const next = data.assignments.find((other) => other.id === item.replacedById);
          return (
            <li key={item.id}>
              <small>
                {userName(data, item.userId)} · {day(item.date)} ·{' '}
                {item.status === 'reassigned' && next ? `moved to ${userName(data, next.userId)}` : 'removed'}
              </small>
            </li>
          );
        })}
        {adjusted.map((item) => (
          <li key={item.id}>
            <small>
              {userName(data, item.userId)} · {day(item.date)} · target changed from {item.originalTarget} to{' '}
              {item.targetQuantity} loads
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
};
