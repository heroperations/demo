import type { Job } from '../../../domain/types';
import { act } from '../../shell/ui';

export const decide = (job: Job, accepted: boolean, note: string): boolean =>
  act(
    { type: 'recordCustomerDecision', jobId: job.id, accepted, note },
    accepted ? 'Customer acceptance recorded.' : 'Sent back for revision.',
  );
