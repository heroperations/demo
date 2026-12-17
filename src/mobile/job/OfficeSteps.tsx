import { IonButton, useIonRouter } from '@ionic/react';
import { useState } from 'react';

import { type Finding, findings, gapsIn } from '../../domain/extract';
import { money, plural } from '../../domain/format';
import { can, rolesWith } from '../../domain/permissions';
import type { Job } from '../../domain/types';
import { TARGET_TRUCKS, workDaysFor } from '../../domain/weather';
import { APPROVAL_STEPS } from '../../features/jobs/approvalSteps';
import { ApprovalStamps } from '../../features/jobs/panels/EstimatePanels';
import { Unpriced } from '../../features/jobs/panels/RequestPanels';
import { Facts } from '../../features/shell/Common';
import { act } from '../../features/shell/ui';
import { useCan, useData, useHerOpsStore } from '../../stores/useHerOpsStore';
import { Sheet } from '../MobileScreen';
import { jobPath } from '../ui';

import { JobFrame } from './JobFrame';
import { ContinueAs, Step, Waiting } from './common';

export const ReceivedStep: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const canAct = role === 'owner' || role === 'foreman';
  return (
    <JobFrame
      job={job}
      footer={
        canAct ? (
          <IonButton
            expand="block"
            onClick={() => act({ type: 'analyze', jobId: job.id }, 'Analysis ready. Review it before relying on it.')}
          >
            Analyze request
          </IonButton>
        ) : (
          <ContinueAs role="owner" />
        )
      }
    >
      <Step title="New customer email">
        <p>
          <strong>{job.request.subject}</strong>
        </p>
        <p className="m-clamp">{job.request.body}</p>
        {!canAct && <Waiting role="owner" />}
      </Step>
    </JobFrame>
  );
};

/** The reader can find two phrases for one field; show them together. */
function grouped(items: Finding[]): [string, string][] {
  const byLabel = new Map<string, string[]>();
  for (const item of items) byLabel.set(item.label, [...(byLabel.get(item.label) ?? []), item.value]);
  return [...byLabel].map(([label, values]) => [label, values.join(' ')]);
}

export const AnalyzedStep: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const router = useIonRouter();
  const gaps = gapsIn(job.request.body);
  return (
    <JobFrame
      job={job}
      footer={
        role === 'foreman' ? (
          <IonButton expand="block" onClick={() => router.push(jobPath(job.id, 'inspect'))}>
            Record inspection
          </IonButton>
        ) : (
          <ContinueAs role="foreman" />
        )
      }
    >
      <Step title="Read from the email" testId="analysis">
        <span className="sim">Simulated AI · advisory only</span>
        <Facts items={grouped(findings(job.request.body))} />
        {gaps.length > 0 && <p className="warning">Not in the email: {gaps.join(', ')}.</p>}
        {role !== 'foreman' && <Waiting role="foreman" />}
      </Step>
    </JobFrame>
  );
};

export const ApprovalStep: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const role = useHerOpsStore((state) => state.role);
  const seesMoney = useCan('data.finance', job.companyId);
  const [comment, setComment] = useState('');
  const [open, setOpen] = useState(false);
  const step = APPROVAL_STEPS[job.stage]!;
  const estimate = job.estimate!;
  const canAct = can(data, role, step.capability, job.companyId);
  const canReturn = can(data, role, 'act.returnForRevision', job.companyId);
  const approve = () => act({ type: step.command, jobId: job.id, comment }, step.done);
  const waitingRole = rolesWith(data, step.capability, job.companyId)[0] ?? 'owner';
  return (
    <JobFrame
      job={job}
      footer={
        canAct ? (
          <>
            {canReturn && (
              <IonButton fill="outline" onClick={() => setOpen(true)}>
                Return…
              </IonButton>
            )}
            <IonButton expand="block" color="success" onClick={approve}>
              {step.action}
            </IonButton>
          </>
        ) : (
          <ContinueAs role={waitingRole} />
        )
      }
    >
      <Step title={step.title} testId="approval">
        {seesMoney && (
          <p className="m-total" data-testid="estimate-total">
            {money(estimate.totalCents)}
          </p>
        )}
        <Facts
          items={[
            ['Work', plural(workDaysFor(estimate.loads, TARGET_TRUCKS), 'day')],
            ['Truck loads', estimate.loads],
            ['Crew hours', estimate.laborHours],
          ]}
        />
        {job.stage === 'pricing' && <Unpriced job={job} />}
        <ApprovalStamps job={job} />
        {!canAct && <Waiting role={waitingRole} />}
      </Step>
      <Sheet title={step.title} open={open} onClose={() => setOpen(false)}>
        <label className="field">
          Comment (required to return for revision)
          <input type="text" value={comment} onChange={(event) => setComment(event.target.value)} />
        </label>
        <div className="m-stack">
          <IonButton
            color="danger"
            expand="block"
            fill="outline"
            onClick={() => {
              if (act({ type: 'returnForRevision', jobId: job.id, comment }, 'Returned for revision.')) setOpen(false);
            }}
          >
            Return for revision
          </IonButton>
          {canAct && (
            <IonButton
              expand="block"
              onClick={() => {
                if (approve()) setOpen(false);
              }}
            >
              {step.action} with comment
            </IonButton>
          )}
        </div>
      </Sheet>
    </JobFrame>
  );
};
