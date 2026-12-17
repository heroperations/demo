import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { day } from '../../../domain/format';
import type { Job } from '../../../domain/types';
import { rosterOf } from '../../../domain/work';
import { useCan, useData } from '../../../stores/useHerOpsStore';
import { userName } from '../../shell/names';
import { act } from '../../shell/ui';

/** Every assigned person and day, so a missing report or photo cannot go unnoticed. Hours and production are kept apart. */
export const CrewRoster: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const rows = rosterOf(data, job);
  if (rows.length === 0) return null;
  return (
    <div data-testid="roster">
      <h3 style={{ fontSize: '0.95rem' }}>Crew and daily status</h3>
      <ul className="rows">
        {rows.map(({ assignment, state, report, hours, flags, simulated }) => (
          <li key={assignment.id}>
            <div className="row">
              <div>
                <strong>
                  {userName(data, assignment.userId)} · {day(assignment.date)}
                </strong>
                <small>
                  {assignment.unit === 'loads'
                    ? `Production: ${report ? report.quantity : 0} of ${assignment.targetQuantity} loads`
                    : 'Required tasks'}
                  {` · Hours worked: ${hours}`}
                </small>
                {flags.length > 0 && <small>Flags: {flags.join('; ')}</small>}
              </div>
              <span className={state === 'verified' ? 'badge ok' : 'badge'}>
                {state === 'missing report' ? 'Missing report' : state[0].toUpperCase() + state.slice(1)}
              </span>
              {simulated && <span className="badge">Simulated</span>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Operational issues and incomplete work, recorded by the crew, the Foreman or management. */
export const IssueLog: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const allowed = useCan('act.issue', job.companyId);
  const [text, setText] = useState('');
  const issues = job.issues ?? [];
  const record = (kind: 'issue' | 'incomplete') => {
    if (act({ type: 'recordIssue', jobId: job.id, text, kind }, 'Recorded.')) setText('');
  };
  return (
    <div data-testid="issues">
      <h3 style={{ fontSize: '0.95rem' }}>Issues and incomplete work ({issues.length})</h3>
      <ul className="rows">
        {issues.map((item) => (
          <li key={item.id}>
            <div className="row">
              <div>
                <strong>{item.kind === 'issue' ? 'Issue' : 'Incomplete work'}</strong>
                <small>
                  {item.text} · {userName(data, item.byId)}
                </small>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {allowed && (
        <>
          <label className="field wide">
            Describe the issue or the work left incomplete
            <input type="text" value={text} onChange={(event) => setText(event.target.value)} />
          </label>
          <div className="buttons">
            <IonButton className="small" fill="outline" onClick={() => record('issue')}>
              Record issue
            </IonButton>
            <IonButton className="small" fill="outline" onClick={() => record('incomplete')}>
              Record incomplete work
            </IonButton>
          </div>
        </>
      )}
    </div>
  );
};
