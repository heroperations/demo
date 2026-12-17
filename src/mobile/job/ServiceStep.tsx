import type { Job } from '../../domain/types';
import { BeforeAfterPhotos, ComplimentaryCost } from '../../features/hoa/BeforeAfter';
import { ServicePlan } from '../../features/hoa/ServicePlan';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

import { JobFrame } from './JobFrame';
import { ContinueAs, Step } from './common';

/** Schedule and dispatch for a fixed-price service on a phone. */
export const ServiceStep: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  return (
    <JobFrame job={job} footer={role === 'owner' ? undefined : <ContinueAs role="owner" />}>
      <Step title={job.stage === 'approved' ? 'Schedule the service' : 'Dispatch the crew'} testId="scheduling">
        <ServicePlan job={job} />
      </Step>
    </JobFrame>
  );
};

/** A complimentary service is finished at closure. There is nothing to bill. */
export const ServiceDoneStep: React.FC<{ job: Job }> = ({ job }) => (
  <JobFrame job={job}>
    <Step title="Complimentary service complete" testId="complimentary">
      <p>
        {job.number} was closed at no charge, so there is no invoice. The resident can request the service again at the
        standard price.
      </p>
      <ComplimentaryCost job={job} />
      <BeforeAfterPhotos job={job} />
    </Step>
  </JobFrame>
);
