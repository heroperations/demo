import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { RATES } from '../../../domain/estimate';
import { dateTime, money } from '../../../domain/format';
import type { Approval, Job } from '../../../domain/types';
import { useHerOpsStore } from '../../../stores/useHerOpsStore';
import { Facts, NeedsRole, Panel } from '../../shell/Common';
import { userName } from '../../shell/names';
import { act } from '../../shell/ui';

export const EstimateView: React.FC<{ job: Job }> = ({ job }) => {
  const estimate = job.estimate;
  if (!estimate || !job.inspection) return null;
  const { lengthFt, widthFt, depthFt } = job.inspection;
  return (
    <Panel title={`Estimate · revision ${job.revision}`} testId="estimate">
      <Facts
        items={[
          ['Dimensions', `${lengthFt} × ${widthFt} × ${depthFt} ft`],
          ['Area', `${estimate.areaSqFt.toLocaleString('en-US')} ft²`],
          ['In-ground volume', `${estimate.bankYd3.toLocaleString('en-US')} yd³`],
          ['Loose volume', `${estimate.looseYd3.toLocaleString('en-US')} yd³`],
          ['Truck loads', estimate.loads],
          ['Labor', `${estimate.laborHours} hours`],
        ]}
      />
      <table className="lines">
        <tbody>
          {estimate.lines.map((line, index) => (
            <tr key={`${line.key}-${index}`}>
              <td>
                {line.label}
                <span className="muted">{line.detail}</span>
              </td>
              <td>{money(line.amountCents)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Total estimate</td>
            <td data-testid="estimate-total">{money(estimate.totalCents)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="hint">
        Fixed rules with demonstration rates, not production pricing. Volume is length × width × depth ÷ 27. Spoil
        swells {Math.round((RATES.swell - 1) * 100)}% when dug. Each truck carries {estimate.truckCapacityYd3} yd³ and
        loads round up.
      </p>
    </Panel>
  );
};

const Stamp: React.FC<{ label: string; approval?: Approval }> = ({ label, approval }) => {
  const data = useHerOpsStore((state) => state.data);
  return (
    <li>
      <div className="row">
        <div>
          <strong>{label}</strong>
          <small>
            {approval
              ? `${userName(data, approval.byId)} · revision ${approval.revision} · ${dateTime(approval.at)}${approval.comment ? ` · “${approval.comment}”` : ''}`
              : 'Not yet given'}
          </small>
        </div>
        <span className={approval ? 'badge ok' : 'badge'}>{approval ? 'Approved' : 'Pending'}</span>
      </div>
    </li>
  );
};

export const ApprovalStamps: React.FC<{ job: Job }> = ({ job }) => (
  <ul className="rows">
    <Stamp label="Foreman approval" approval={job.foremanApproval} />
    <Stamp label="Management approval" approval={job.ownerApproval} />
  </ul>
);

export const ApprovalPanel: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const [comment, setComment] = useState('');
  const step = job.stage === 'estimated' ? 'foreman' : 'owner';
  const canAct = role === step;
  const ownerWaiting = role === 'owner' && step === 'foreman';
  return (
    <Panel title={step === 'foreman' ? 'Foreman review' : 'Management approval'} action testId="approval">
      <ApprovalStamps job={job} />
      {canAct ? (
        <>
          <div className="fields" style={{ marginTop: 12 }}>
            <label className="field wide">
              Comment (required to return for revision)
              <input type="text" value={comment} onChange={(event) => setComment(event.target.value)} />
            </label>
          </div>
          <div className="buttons pinned">
            <IonButton
              color="success"
              onClick={() =>
                act(
                  { type: step === 'foreman' ? 'foremanApprove' : 'ownerApprove', jobId: job.id, comment },
                  `Revision ${job.revision} approved.`,
                )
              }
            >
              Approve estimate
            </IonButton>
            <IonButton
              color="danger"
              fill="outline"
              onClick={() => act({ type: 'returnForRevision', jobId: job.id, comment }, 'Returned for revision.')}
            >
              Return for revision
            </IonButton>
          </div>
        </>
      ) : ownerWaiting ? (
        <>
          <div className="buttons" style={{ marginTop: 12 }}>
            <IonButton disabled>Approve estimate</IonButton>
          </div>
          <p className="hint">The Foreman must approve the current revision before management can.</p>
          <NeedsRole roles={['foreman']} what="The first approval" />
        </>
      ) : (
        <NeedsRole roles={[step]} what="This approval" />
      )}
    </Panel>
  );
};
