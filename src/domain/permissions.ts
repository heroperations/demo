import type { AppData, Capability, Command, Job, ModuleKey, Permissions, Role } from './types';

export type { ModuleKey };

export const ROLES: Role[] = ['owner', 'estimator', 'foreman', 'employee', 'accounting'];

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner / Manager',
  estimator: 'Estimator',
  foreman: 'Foreman',
  employee: 'Field Employee',
  accounting: 'Accounting',
};

/** The capability each state change needs. Enforced in `apply`, not only in the UI. */
export const COMMAND_CAPABILITY: Record<Command['type'], Capability> = {
  analyze: 'act.plan',
  updateScope: 'act.plan',
  priceScopeLine: 'act.price',
  confirmLocate: 'act.plan',
  approveReply: 'act.plan',
  saveInspection: 'act.inspect',
  addEvidence: 'act.evidence',
  approveScope: 'act.scopeApprove',
  submitPricing: 'act.price',
  approveFinancial: 'act.financialApprove',
  recordCustomerDecision: 'act.customerDecision',
  returnForRevision: 'act.returnForRevision',
  schedule: 'act.schedule',
  dispatch: 'act.schedule',
  openRevision: 'act.schedule',
  clockIn: 'act.field',
  clockOut: 'act.field',
  addDocument: 'act.project',
  runPreparedAnalysis: 'act.project',
  resolveFinding: 'act.project',
  completePrerequisite: 'act.plan',
  completeInspection: 'act.completionReview',
  raiseBlocker: 'act.project',
  resolveBlocker: 'act.project',
  completeChecklistItem: 'act.field',
  reopenChecklistItem: 'act.field',
  submitWorkReport: 'act.field',
  assignFollowUp: 'act.assign',
  reassignWork: 'act.assign',
  adjustTargets: 'act.assign',
  recordIssue: 'act.issue',
  closeJob: 'act.closeJob',
  addCrewTime: 'act.crewTime',
  verifyWorkReport: 'act.completionReview',
  returnWorkReport: 'act.completionReview',
  requestBids: 'act.subcontract',
  selectBid: 'act.subcontract',
  prepareInvoice: 'act.invoicePrepare',
  releaseInvoice: 'act.invoiceRelease',
};

const modules = (...keys: ModuleKey[]): Capability[] => keys.map((key) => `module.${key}` as const);

/** The starting permissions of a company. Each company holds its own copy, so each can differ. */
export const defaultPermissions = (): Permissions => ({
  owner: [
    ...modules(
      'dashboard',
      'inbox',
      'jobs',
      'estimates',
      'approvals',
      'schedule',
      'invoices',
      'workforce',
      'equipment',
      'suppliers',
      'financials',
      'opportunities',
      'subcontractors',
      'roadmap',
    ),
    'data.finance',
    'act.plan',
    'act.returnForRevision',
    'act.financialApprove',
    'act.customerDecision',
    'act.schedule',
    'act.completionReview',
    'act.assign',
    'act.closeJob',
    'act.issue',
    'act.invoiceRelease',
    'act.project',
    'act.subcontract',
  ],
  estimator: [
    ...modules('dashboard', 'jobs', 'estimates', 'approvals', 'suppliers', 'subcontractors', 'roadmap'),
    'data.finance',
    'act.price',
    'act.returnForRevision',
    'act.project',
  ],
  foreman: [
    ...modules('dashboard', 'inbox', 'jobs', 'approvals', 'schedule', 'workforce', 'equipment', 'suppliers', 'roadmap'),
    'act.plan',
    'act.inspect',
    'act.evidence',
    'act.scopeApprove',
    'act.returnForRevision',
    'act.project',
    'act.crewTime',
    'act.completionReview',
    'act.issue',
  ],
  employee: [...modules('dashboard', 'jobs', 'schedule', 'roadmap'), 'act.evidence', 'act.field', 'act.issue'],
  accounting: [
    ...modules('dashboard', 'jobs', 'estimates', 'invoices', 'suppliers', 'financials', 'roadmap'),
    'data.finance',
    'act.invoicePrepare',
  ],
});

export const permissionsOf = (data: AppData, companyId: string = data.activeCompanyId): Permissions =>
  data.companies.find((company) => company.id === companyId)?.permissions ?? defaultPermissions();

export const can = (data: AppData, role: Role, capability: Capability, companyId?: string): boolean =>
  permissionsOf(data, companyId)[role].includes(capability);

/** Roles that hold a capability, in display order. Used to tell a person who could do it. */
export const rolesWith = (data: AppData, capability: Capability, companyId?: string): Role[] =>
  ROLES.filter((role) => can(data, role, capability, companyId));

export const moduleCapability = (module: ModuleKey): Capability => `module.${module}`;

export const canSee = (data: AppData, role: Role, module: ModuleKey): boolean =>
  can(data, role, moduleCapability(module));

export const rolesForModule = (data: AppData, module: ModuleKey): Role[] => rolesWith(data, moduleCapability(module));

/** Employees see only their own assignments; accounting sees work that has reached completion. */
export function visibleJobs(jobs: Job[], userId: string, role: Role): Job[] {
  if (role === 'employee') return jobs.filter((job) => job.dispatch?.employeeIds.includes(userId));
  if (role === 'accounting') return jobs.filter((job) => ['completed', 'invoiced', 'released'].includes(job.stage));
  return jobs;
}
