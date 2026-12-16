import { IonButton, useIonRouter } from '@ionic/react';
import { useState } from 'react';

import { type Finding, findings, gapsIn } from '../../domain/extract';
import { money, plural } from '../../domain/format';
import type { Job } from '../../domain/types';
import { TARGET_TRUCKS, workDaysFor } from '../../domain/weather';
import { ApprovalStamps } from '../../features/jobs/panels/EstimatePanels';
import { Unpriced } from '../../features/jobs/panels/RequestPanels';
import { Facts } from '../../features/shell/Common';
import { act } from '../../features/shell/ui';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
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
  const role = useHerOpsStore((state) => state.role);
  const [comment, setComment] = useState('');
  const [open, setOpen] = useState(false);
  const step = job.stage === 'estimated' ? 'foreman' : 'owner';
  const estimate = job.estimate!;
  const margin = estimate.lines.find((line) => line.key === 'margin')?.amountCents ?? 0;
  const approve = () =>
    act(
      { type: step === 'foreman' ? 'foremanApprove' : 'ownerApprove', jobId: job.id, comment },
      `Revision ${job.revision} approved.`,
    );
  return (
    <JobFrame
      job={job}
      footer={
        role === step ? (
          <>
            <IonButton fill="outline" onClick={() => setOpen(true)}>
              Return…
            </IonButton>
            <IonButton expand="block" color="success" onClick={approve}>
              Approve estimate
            </IonButton>
          </>
        ) : (
          <ContinueAs role={step} />
        )
      }
    >
      <Step title={step === 'foreman' ? 'Foreman review' : 'Management approval'} testId="approval">
        <p className="m-total" data-testid="estimate-total">
          {money(estimate.totalCents)}
        </p>
        <Facts
          items={[
            ['Work', plural(workDaysFor(estimate.loads, TARGET_TRUCKS), 'day')],
            ['Truck loads', estimate.loads],
            ['Margin', money(margin)],
          ]}
        />
        <Unpriced job={job} editable={role === 'owner' || role === 'foreman'} />
        <ApprovalStamps job={job} />
        {role !== step && <Waiting role={step} />}
      </Step>
      <Sheet title="Review the estimate" open={open} onClose={() => setOpen(false)}>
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
          <IonButton
            expand="block"
            onClick={() => {
              if (approve()) setOpen(false);
            }}
          >
            Approve with comment
          </IonButton>
        </div>
      </Sheet>
    </JobFrame>
  );
};
