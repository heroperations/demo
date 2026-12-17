import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { dateTime } from '../../../domain/format';
import { unpricedLines } from '../../../domain/scope';
import type { Job } from '../../../domain/types';
import { useCan, useHerOpsStore } from '../../../stores/useHerOpsStore';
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
    {job.request.missing.length > 0 && <p className="muted">Not in the email: {job.request.missing.join(', ')}.</p>}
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

/** Scope nobody has priced is called out and blocks approval until it has a number. */
export const Unpriced: React.FC<{ job: Job }> = ({ job }) => {
  const [prices, setPrices] = useState<Record<string, string>>({});
  const canPrice = useCan('act.price', job.companyId) && job.stage !== 'analyzed' && job.stage !== 'estimated';
  const lines = unpricedLines(job);
  if (lines.length === 0) return null;
  return (
    <div className="warning" data-testid="unpriced">
      <strong>
        {canPrice
          ? 'Not in the price yet. Submitting the price is blocked.'
          : 'Added scope. The Estimator will price it.'}
      </strong>
      {lines.map((line) => (
        <div className="inline-form" key={line}>
          {canPrice ? (
            <label className="field">
              {line}: price in dollars (0 if no charge)
              <input
                type="number"
                min="0"
                inputMode="decimal"
                value={prices[line] ?? ''}
                onChange={(event) => setPrices({ ...prices, [line]: event.target.value })}
              />
            </label>
          ) : (
            <span>{line}</span>
          )}
          {canPrice && (
            <IonButton
              onClick={() =>
                act(
                  {
                    type: 'priceScopeLine',
                    jobId: job.id,
                    line,
                    amountCents: prices[line]?.trim() ? Math.round(Number(prices[line]) * 100) : -1,
                  },
                  'Added scope priced. The estimate has a new revision.',
                )
              }
            >
              Add to price
            </IonButton>
          )}
        </div>
      ))}
    </div>
  );
};

export const AnalysisPanel: React.FC<{ job: Job; editable: boolean }> = ({ job, editable }) => {
  const [draft, setDraft] = useState<string | null>(null);
  if (!job.analysis) return null;
  const { assumptions, nextSteps } = job.analysis;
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
      <Unpriced job={job} />
      <details>
        <summary>Assumptions and next steps</summary>
        <ul>
          {[...assumptions, ...nextSteps].map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </details>
    </Panel>
  );
};
