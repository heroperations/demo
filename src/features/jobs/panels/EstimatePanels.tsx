import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { RATES } from '../../../domain/estimate';
import { dateTime, money } from '../../../domain/format';
import { can, rolesWith } from '../../../domain/permissions';
import type { Approval, Job } from '../../../domain/types';
import { useCan, useData, useHerOpsStore } from '../../../stores/useHerOpsStore';
import { Facts, NeedsRole, Panel } from '../../shell/Common';
import { userName } from '../../shell/names';
import { act } from '../../shell/ui';
import { APPROVAL_STEPS } from '../approvalSteps';

import { Unpriced } from './RequestPanels';

export const EstimateView: React.FC<{ job: Job }> = ({ job }) => {
  const seesMoney = useCan('data.finance', job.companyId);
  const estimate = job.estimate;
  if (!estimate || !job.inspection) return null;
  const { lengthFt, widthFt, depthFt } = job.inspection;
  return (
    <Panel
      title={seesMoney ? `Estimate · revision ${job.revision}` : `Quantities · revision ${job.revision}`}
      testId="estimate"
    >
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
      {seesMoney && (
        <>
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
            Fixed rules with demonstration rates ({estimate.pricingVersion}), not production pricing. Volume is length ×
            width × depth ÷ 27. Spoil swells {Math.round((RATES.swell - 1) * 100)}% when dug. Each truck carries{' '}
            {estimate.truckCapacityYd3} yd³ and loads round up.
          </p>
        </>
      )}
    </Panel>
  );
};

const Stamp: React.FC<{ label: string; approval?: Approval }> = ({ label, approval }) => {
  const data = useData();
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

export const ApprovalStamps: React.FC<{ job: Job }> = ({ job }) => {
  const seesMoney = useCan('data.finance', job.companyId);
  return (
    <ul className="rows">
      <Stamp label="Scope approval (Foreman)" approval={job.scopeApproval} />
      {seesMoney && <Stamp label="Pricing (Estimator)" approval={job.pricingApproval} />}
      {seesMoney && <Stamp label="Financial approval" approval={job.financialApproval} />}
    </ul>
  );
};

export const ApprovalPanel: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const role = useHerOpsStore((state) => state.role);
  const [comment, setComment] = useState('');
  const step = APPROVAL_STEPS[job.stage];
  if (!step) return null;
  const canAct = can(data, role, step.capability, job.companyId);
  const canReturn = can(data, role, 'act.returnForRevision', job.companyId);
  return (
    <Panel title={step.title} action testId="approval">
      <ApprovalStamps job={job} />
      {job.stage === 'pricing' && <Unpriced job={job} />}
      {canAct ? (
        <>
          <div className="fields" style={{ marginTop: 12 }}>
            <label className="field wide">
              Comment (required to return for revision)
              <input type="text" value={comment} onChange={(event) => setComment(event.target.value)} />
            </label>
          </div>
          <div className="buttons pinned">
            <IonButton color="success" onClick={() => act({ type: step.command, jobId: job.id, comment }, step.done)}>
              {step.action}
            </IonButton>
            {canReturn && (
              <IonButton
                color="danger"
                fill="outline"
                onClick={() => act({ type: 'returnForRevision', jobId: job.id, comment }, 'Returned for revision.')}
              >
                Return for revision
              </IonButton>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="hint">{step.waitingFor}</p>
          <NeedsRole roles={rolesWith(data, step.capability, job.companyId)} what="This step" />
        </>
      )}
    </Panel>
  );
};
