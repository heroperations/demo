import type { Command, Job, Role } from './types';

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner / Manager',
  foreman: 'Foreman',
  employee: 'Field Employee',
  accounting: 'Accounting',
};

/** Which roles may perform each state change. Enforced in `apply`, not only in the UI. */
export const COMMAND_ROLES: Record<Command['type'], Role[]> = {
  analyze: ['owner', 'foreman'],
  updateScope: ['owner', 'foreman'],
  priceScopeLine: ['owner', 'foreman'],
  confirmLocate: ['owner', 'foreman'],
  approveReply: ['owner', 'foreman'],
  saveInspection: ['foreman'],
  addEvidence: ['foreman', 'employee'],
  foremanApprove: ['foreman'],
  ownerApprove: ['owner'],
  recordCustomerDecision: ['owner'],
  returnForRevision: ['foreman', 'owner'],
  schedule: ['owner'],
  dispatch: ['owner'],
  openRevision: ['owner'],
  clockIn: ['employee'],
  clockOut: ['employee'],
  updateProgress: ['employee'],
  recordLoads: ['employee', 'foreman'],
  addCrewTime: ['foreman'],
  submitWork: ['employee'],
  approveCompletion: ['owner', 'foreman'],
  returnWork: ['owner', 'foreman'],
  prepareInvoice: ['accounting'],
  releaseInvoice: ['owner'],
};

export type ModuleKey =
  | 'dashboard'
  | 'inbox'
  | 'jobs'
  | 'estimates'
  | 'approvals'
  | 'schedule'
  | 'invoices'
  | 'workforce'
  | 'equipment'
  | 'suppliers'
  | 'financials'
  | 'opportunities'
  | 'roadmap';

export const MODULE_ROLES: Record<ModuleKey, Role[]> = {
  dashboard: ['owner', 'foreman', 'employee', 'accounting'],
  inbox: ['owner', 'foreman'],
  jobs: ['owner', 'foreman', 'employee', 'accounting'],
  estimates: ['owner', 'foreman', 'accounting'],
  approvals: ['owner', 'foreman'],
  schedule: ['owner', 'foreman', 'employee'],
  invoices: ['owner', 'accounting'],
  workforce: ['owner', 'foreman'],
  equipment: ['owner', 'foreman'],
  suppliers: ['owner', 'foreman', 'accounting'],
  financials: ['owner', 'accounting'],
  opportunities: ['owner'],
  roadmap: ['owner', 'foreman', 'employee', 'accounting'],
};

export const canSee = (role: Role, module: ModuleKey): boolean => MODULE_ROLES[module].includes(role);

/** Employees see only their own assignments; accounting sees work that has reached completion. */
export function visibleJobs(jobs: Job[], userId: string, role: Role): Job[] {
  if (role === 'employee') return jobs.filter((job) => job.dispatch?.employeeIds.includes(userId));
  if (role === 'accounting') return jobs.filter((job) => ['completed', 'invoiced', 'released'].includes(job.stage));
  return jobs;
}
