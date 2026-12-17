import { IonButton } from '@ionic/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { dateTime } from '../../../domain/format';
import type { Job } from '../../../domain/types';
import { useCan, useData } from '../../../stores/useHerOpsStore';
import { Panel } from '../../shell/Common';
import { userName } from '../../shell/names';
import { act } from '../../shell/ui';

/** The project a work package belongs to: its other packages, documents on record and open blockers. */
export const ProjectPanel: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const canEdit = useCan('act.project', job.companyId);
  const [summary, setSummary] = useState('');
  const [resolution, setResolution] = useState('');
  const project = data.projects.find((item) => item.id === job.projectId);
  if (!project) return null;
  const packages = data.jobs.filter((item) => item.projectId === project.id);
  const documents = data.documents.filter((item) => item.projectId === project.id);
  const blockers = data.blockers.filter((item) => item.projectId === project.id);
  const open = blockers.filter((item) => item.status === 'open');
  return (
    <Panel title={`Project: ${project.name}`} testId="project">
      <p className="muted">
        Work package {packages.findIndex((item) => item.id === job.id) + 1} of {packages.length} ·{' '}
        {packages.map((item, index) => (
          <span key={item.id}>
            {index > 0 && ', '}
            {item.id === job.id ? item.number : <Link to={`/app/jobs/${item.id}`}>{item.number}</Link>}
          </span>
        ))}
      </p>
      {open.map((item) => (
        <div key={item.id} className={item.severity === 'critical' ? 'notice error' : 'notice'} role="status">
          <strong>{item.severity === 'critical' ? 'Critical blocker' : 'Warning'}:</strong> {item.summary}
          <small style={{ display: 'block' }}>
            Affects{' '}
            {data.jobs
              .filter((entry) => item.workPackageIds.includes(entry.id))
              .map((entry) => entry.number)
              .join(', ')}{' '}
            · raised by {userName(data, item.raisedById)} · {dateTime(item.raisedAt)}
          </small>
          {canEdit && (
            <div className="fields" style={{ marginTop: 8 }}>
              <label className="field wide">
                How was it resolved?
                <input type="text" value={resolution} onChange={(event) => setResolution(event.target.value)} />
              </label>
              <IonButton
                fill="outline"
                className="small"
                onClick={() =>
                  act({ type: 'resolveBlocker', blockerId: item.id, resolution }, 'Blocker resolved.') &&
                  setResolution('')
                }
              >
                Resolve blocker
              </IonButton>
            </div>
          )}
        </div>
      ))}
      {open.length === 0 && <p className="muted">No open blockers.</p>}
      {canEdit && (
        <div className="fields">
          <label className="field wide">
            Raise a critical blocker on this work package
            <input type="text" value={summary} onChange={(event) => setSummary(event.target.value)} />
          </label>
          <IonButton
            fill="outline"
            className="small"
            onClick={() =>
              act(
                {
                  type: 'raiseBlocker',
                  projectId: project.id,
                  workPackageIds: [job.id],
                  severity: 'critical',
                  summary,
                },
                'Blocker raised.',
              ) && setSummary('')
            }
          >
            Raise blocker
          </IonButton>
        </div>
      )}
      <h3 style={{ fontSize: '0.95rem' }}>Documents on record ({documents.length})</h3>
      {documents.length === 0 ? (
        <p className="muted">None recorded.</p>
      ) : (
        <ul className="rows">
          {documents.map((item) => (
            <li key={item.id}>
              <div className="row">
                <div>
                  {item.name}
                  <small>
                    {item.kind} · {item.source}
                  </small>
                </div>
                <span className="badge">Not analyzed</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};
