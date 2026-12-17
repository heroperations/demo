import { IonButton, IonPage } from '@ionic/react';
import { useParams } from 'react-router-dom';

import { SCENARIO_JOB_ID } from '../../data/requests';
import { canSee, visibleJobs } from '../../domain/permissions';
import { templateOf } from '../../domain/services';
import { stageIndex } from '../../domain/stages';
import type { Job } from '../../domain/types';
import { useActorId, useData, useHerOpsStore } from '../../stores/useHerOpsStore';
import { MobileScreen } from '../MobileScreen';

import { CompletedStep, InvoiceStep } from './BillSteps';
import { FieldStep, OfficeStep, SubmittedStep } from './FieldSteps';
import { AnalyzedStep, ApprovalStep, ReceivedStep } from './OfficeSteps';
import { ApprovedStep, ScheduledStep } from './PlanSteps';
import { ServiceDoneStep, ServiceStep } from './ServiceStep';
import { ContinueAs } from './common';

/** Finds the job in the address and hands it on only to a role that may see it. */
export const WithJob: React.FC<{ children: (job: Job) => React.ReactNode }> = ({ children }) => {
  const { jobId = '' } = useParams();
  const data = useData();
  const role = useHerOpsStore((state) => state.role);
  const me = useActorId();
  const simulateRequest = useHerOpsStore((state) => state.simulateRequest);
  const job = data.jobs.find((item) => item.id === jobId);

  if (!job) {
    return (
      <MobileScreen title="Job not found" back="/app/jobs">
        <div className="page">
          {jobId === SCENARIO_JOB_ID ? (
            <>
              <p>The demonstration request has not arrived yet.</p>
              <IonButton onClick={simulateRequest}>Receive the request</IonButton>
            </>
          ) : (
            <p>No job has that reference.</p>
          )}
        </div>
      </MobileScreen>
    );
  }
  if (visibleJobs([job], me, role).length === 0 || !canSee(data, role, 'jobs')) {
    return (
      <MobileScreen title={job.number} back="/app/jobs" footer={<ContinueAs role="owner" />}>
        <div className="page">
          <p>
            {role === 'employee'
              ? 'This job is not assigned to you.'
              : 'Accounting sees a job once its completion is approved.'}
          </p>
        </div>
      </MobileScreen>
    );
  }
  return <>{children(job)}</>;
};

const StageStep: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const data = useData();
  const fixedPrice = templateOf(data, job).unit === 'tasks';
  const officeOnly =
    (role === 'employee' && stageIndex(job.stage) >= stageIndex('submitted')) ||
    (role === 'foreman' && stageIndex(job.stage) >= stageIndex('completed'));
  if (officeOnly) return <OfficeStep job={job} />;
  // Keys keep a form from carrying one stage's or one revision's entries into the next.
  switch (job.stage) {
    case 'received':
      return <ReceivedStep job={job} />;
    case 'analyzed':
      return <AnalyzedStep job={job} />;
    case 'estimated':
    case 'pricing':
    case 'owner_review':
      return <ApprovalStep key={job.stage} job={job} />;
    case 'approved':
      return fixedPrice ? <ServiceStep job={job} /> : <ApprovedStep key={job.revision} job={job} />;
    case 'scheduled':
      return fixedPrice ? <ServiceStep job={job} /> : <ScheduledStep key={job.schedule?.truckCount} job={job} />;
    case 'dispatched':
    case 'in_progress':
      return <FieldStep job={job} />;
    case 'submitted':
      return <SubmittedStep job={job} />;
    case 'completed':
      return <CompletedStep job={job} />;
    default:
      return job.servicePrice?.complimentary ? <ServiceDoneStep job={job} /> : <InvoiceStep job={job} />;
  }
};

const JobScreen: React.FC = () => (
  <IonPage>
    <WithJob>{(job) => <StageStep job={job} />}</WithJob>
  </IonPage>
);

export default JobScreen;
