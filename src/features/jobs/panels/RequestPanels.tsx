import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { dateTime } from '../../../domain/format';
import type { Job } from '../../../domain/types';
import { useHerOpsStore } from '../../../stores/useHerOpsStore';
import { NeedsRole, Panel } from '../../shell/Common';
import { act } from '../../shell/ui';

export const RequestEmail: React.FC<{ job: Job }> = ({ job }) => (
  <Panel title="Customer request">
    <span className="sim">Simulated email</span>
    <p className="muted">
      From {job.request.from} · {dateTime(job.request.receivedAt)}
    </p>
    <p>
      <strong>{job.request.subject}</strong>
    </p>
    <div className="email">{job.request.body}</div>
    <p className="muted">Missing from the request: {job.request.missing.join(', ')}.</p>
  </Panel>
);

export const AnalyzePanel: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  return (
    <Panel title="Analyze the request" action>
      <p>Pull out requirements, measurements and gaps for a person to check.</p>
      {role === 'owner' || role === 'foreman' ? (
        <IonButton
          onClick={() => act({ type: 'analyze', jobId: job.id }, 'Analysis ready. Review it before relying on it.')}
        >
          Analyze request
        </IonButton>
      ) : (
        <NeedsRole roles={['owner', 'foreman']} what="Analyzing a request" />
      )}
    </Panel>
  );
};

const List: React.FC<{ title: string; items: string[] }> = ({ title, items }) => (
  <>
    <h3 style={{ fontSize: '0.9rem', margin: '12px 0 4px' }}>{title}</h3>
    <ul style={{ margin: 0, paddingLeft: 18 }}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  </>
);

export const AnalysisPanel: React.FC<{ job: Job; editable: boolean }> = ({ job, editable }) => {
  const [draft, setDraft] = useState<string | null>(null);
  if (!job.analysis) return null;
  const { requirements, known, missing, assumptions, nextSteps } = job.analysis;
  return (
    <Panel title="Scope of work" testId="analysis">
      <span className="sim">Simulated AI · advisory only</span>
      {draft === null ? (
        <>
          <ul style={{ marginTop: 0, paddingLeft: 18 }}>
            {job.scope.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {editable && (
            <IonButton fill="outline" className="small" onClick={() => setDraft(job.scope.join('\n'))}>
              Edit scope
            </IonButton>
          )}
        </>
      ) : (
        <div className="fields">
          <label className="field wide">
            Scope lines, one per line
            <textarea rows={6} value={draft} onChange={(event) => setDraft(event.target.value)} />
          </label>
          <div className="buttons">
            <IonButton
              className="small"
              onClick={() => {
                if (act({ type: 'updateScope', jobId: job.id, scope: draft.split('\n') }, 'Scope saved.'))
                  setDraft(null);
              }}
            >
              Save scope
            </IonButton>
            <IonButton fill="clear" className="small" onClick={() => setDraft(null)}>
              Cancel
            </IonButton>
          </div>
        </div>
      )}
      <details>
        <summary style={{ minHeight: 36, cursor: 'pointer', paddingTop: 10 }}>Extraction details and gaps</summary>
        <List title="Requirements" items={requirements} />
        <List title="Known measurements" items={known} />
        <List title="Missing information" items={missing} />
        <List title="Assumptions" items={assumptions} />
        <List title="Recommended next steps" items={nextSteps} />
      </details>
    </Panel>
  );
};
