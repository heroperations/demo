import type { Job, Role, Stage } from './types';

export const STAGES: Stage[] = [
  'received',
  'analyzed',
  'estimated',
  'owner_review',
  'approved',
  'scheduled',
  'dispatched',
  'in_progress',
  'submitted',
  'completed',
  'invoiced',
  'released',
];

export const STAGE_INFO: Record<Stage, { label: string; next: string; role: Role | null }> = {
  received: { label: 'New request', next: 'Analyze the request', role: 'owner' },
  analyzed: { label: 'Awaiting inspection', next: 'Record the site inspection', role: 'foreman' },
  estimated: { label: 'Foreman review', next: 'Review and approve the estimate', role: 'foreman' },
  owner_review: { label: 'Owner review', next: 'Give management approval', role: 'owner' },
  approved: { label: 'Approved', next: 'Schedule the work', role: 'owner' },
  scheduled: { label: 'Scheduled', next: 'Dispatch crew and equipment', role: 'owner' },
  dispatched: { label: 'Dispatched', next: 'Clock in on site', role: 'employee' },
  in_progress: { label: 'On site', next: 'Finish, clock out and submit', role: 'employee' },
  submitted: { label: 'Completion review', next: 'Review the completed work', role: 'foreman' },
  completed: { label: 'Completed', next: 'Prepare the invoice', role: 'accounting' },
  invoiced: { label: 'Invoice draft', next: 'Authorize invoice release', role: 'owner' },
  released: { label: 'Invoice released', next: 'Nothing further to do', role: null },
};

export const stageIndex = (stage: Stage): number => STAGES.indexOf(stage);

export const awaitingCustomer = (job: Job): boolean => job.acceptance?.revision !== job.revision;

/** The next step in words. Approval is followed by the customer's answer before any date is set. */
export const nextStep = (job: Job): string =>
  job.stage === 'approved' && awaitingCustomer(job) ? 'Record customer acceptance' : STAGE_INFO[job.stage].next;
