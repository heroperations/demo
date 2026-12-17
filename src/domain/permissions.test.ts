import { describe, expect, it } from 'vitest';

import { PERSONA, SERVICE_IDS } from '../data/catalog';
import { SCENARIO_JOB_ID as ID } from '../data/requests';
import { buildStage, createSeed } from '../data/seed';

import { can, canSee, COMMAND_CAPABILITY, ROLES, rolesForModule, rolesWith } from './permissions';
import { templateOf } from './services';
import type { AppData, Command, Role } from './types';
import { advanceClock, apply } from './workflow/apply';

const { owner, estimator, foreman, employee } = PERSONA;

/** Who may run each command. The Foreman approves scope and no longer prices; the Estimator prices. */
const WHO: Record<Command['type'], Role[]> = {
  analyze: ['owner', 'foreman'],
  updateScope: ['owner', 'foreman'],
  priceScopeLine: ['estimator'],
  confirmLocate: ['owner', 'foreman'],
  approveReply: ['owner', 'foreman'],
  saveInspection: ['foreman'],
  addEvidence: ['foreman', 'employee'],
  approveScope: ['foreman'],
  submitPricing: ['estimator'],
  approveFinancial: ['owner'],
  recordCustomerDecision: ['owner'],
  returnForRevision: ['owner', 'estimator', 'foreman'],
  schedule: ['owner'],
  dispatch: ['owner'],
  openRevision: ['owner'],
  clockIn: ['employee'],
  clockOut: ['employee'],
  addDocument: ['owner', 'estimator', 'foreman'],
  raiseBlocker: ['owner', 'estimator', 'foreman'],
  resolveBlocker: ['owner', 'estimator', 'foreman'],
  completeChecklistItem: ['employee'],
  reopenChecklistItem: ['employee'],
  addCrewTime: ['foreman'],
  submitWorkReport: ['employee'],
  verifyWorkReport: ['owner', 'foreman'],
  returnWorkReport: ['owner', 'foreman'],
  assignFollowUp: ['owner'],
  reassignWork: ['owner'],
  adjustTargets: ['owner'],
  runPreparedAnalysis: ['owner', 'estimator', 'foreman'],
  resolveFinding: ['owner', 'estimator', 'foreman'],
  completePrerequisite: ['owner', 'foreman'],
  completeInspection: ['owner', 'foreman'],
  recordIssue: ['owner', 'foreman', 'employee'],
  closeJob: ['owner'],
  prepareInvoice: ['accounting'],
  releaseInvoice: ['owner'],
  requestBids: ['owner'],
  selectBid: ['owner'],
};

describe('capability permissions', () => {
  const data = createSeed();

  it('grants every command to the roles in the approval model', () => {
    for (const [type, roles] of Object.entries(WHO)) {
      const held = ROLES.filter((role) => can(data, role, COMMAND_CAPABILITY[type as Command['type']]));
      expect(held.sort(), type).toEqual([...roles].sort());
    }
  });

  it('lets the Estimator price and return work, and see money, but not approve scope or money', () => {
    expect(can(data, 'estimator', 'act.price')).toBe(true);
    expect(can(data, 'estimator', 'data.finance')).toBe(true);
    expect(can(data, 'estimator', 'act.scopeApprove')).toBe(false);
    expect(can(data, 'estimator', 'act.financialApprove')).toBe(false);
    expect(canSee(data, 'estimator', 'estimates')).toBe(true);
    expect(canSee(data, 'estimator', 'invoices')).toBe(false);
    expect(rolesForModule(data, 'estimates')).toContain('estimator');
  });

  it('keeps prices and the pricing screens away from the Foreman and the field', () => {
    for (const role of ['foreman', 'employee'] as const) {
      expect(can(data, role, 'data.finance'), role).toBe(false);
      expect(can(data, role, 'act.price'), role).toBe(false);
      expect(canSee(data, role, 'estimates'), role).toBe(false);
      expect(canSee(data, role, 'financials'), role).toBe(false);
    }
  });

  it('rejects an Estimator command with the roles that could run it', () => {
    const result = apply(buildStage('estimated'), estimator, { type: 'approveScope', jobId: ID, comment: 'x' });
    expect(result).toEqual({ ok: false, reason: 'This action needs the Foreman role.' });
  });

  it('reads roles from the company, so a company can change who may act', () => {
    const analyzed = buildStage('analyzed');
    const company = analyzed.companies[0];
    const stricter: AppData = {
      ...analyzed,
      companies: [
        {
          ...company,
          permissions: { ...company.permissions, foreman: company.permissions.foreman.filter((c) => c !== 'act.plan') },
        },
      ],
    };
    const command: Command = { type: 'updateScope', jobId: ID, scope: ['Anything'] };
    const result = apply(stricter, foreman, command);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toBe('This action needs the Owner / Manager role.');
    expect(rolesWith(stricter, 'act.plan')).toEqual(['owner']);
    expect(rolesWith(analyzed, 'act.plan')).toEqual(['owner', 'foreman']);
  });

  it('keeps the other roles unchanged for the same company', () => {
    expect(can(createSeed(), 'accounting', 'act.invoicePrepare')).toBe(true);
    expect(can(createSeed(), 'employee', 'act.invoicePrepare')).toBe(false);
  });
});

describe('workflow templates', () => {
  /** An approved job that has nobody's approval, acceptance or locate on it. */
  function bare(serviceId: string): AppData {
    const data = buildStage('approved');
    const job = data.jobs.find((item) => item.id === ID)!;
    Object.assign(job, {
      serviceId,
      scopeApproval: undefined,
      pricingApproval: undefined,
      financialApproval: undefined,
      acceptance: undefined,
      locate: undefined,
    });
    return data;
  }
  const schedule: Command = { type: 'schedule', jobId: ID, date: '2026-12-17', startTime: '07:00', truckCount: 1 };

  it('gives each service the template it points to', () => {
    const data = createSeed();
    const job = data.jobs[0];
    expect(templateOf(data, job).approvalRequired).toBe(true);
    expect(templateOf(data, { ...job, serviceId: SERVICE_IDS.driveway }).approvalRequired).toBe(false);
    expect(templateOf(data, { ...job, serviceId: 'unknown' }).approvalRequired).toBe(true);
  });

  it('still needs every approval for a construction job', () => {
    const result = apply(bare(SERVICE_IDS.excavation), owner, schedule);
    expect(!result.ok && result.reason).toMatch(/scope, pricing and financial/);
  });

  it('lets a standard service skip the approval chain and the locate', () => {
    let data = bare(SERVICE_IDS.driveway);
    const scheduled = apply(data, owner, { ...schedule, truckCount: 0 });
    if (!scheduled.ok) throw new Error(scheduled.reason);
    data = scheduled.data;
    const dispatched = apply(data, owner, {
      type: 'dispatch',
      jobId: ID,
      foremanId: foreman,
      employeeIds: [employee],
      truckIds: [],
      driverIds: [],
      equipmentIds: [],
    });
    expect(dispatched.ok).toBe(true);
  });

  it('runs a standard service to submitted work with no estimator step and its own checklist', () => {
    const step = (data: AppData, actor: string, command: Command): AppData => {
      const result = apply(data, actor, command);
      if (!result.ok) throw new Error(`${command.type}: ${result.reason}`);
      return result.data;
    };
    let data = step(bare(SERVICE_IDS.driveway), owner, { ...schedule, truckCount: 0 });
    data = step(data, owner, {
      type: 'dispatch',
      jobId: ID,
      foremanId: foreman,
      employeeIds: [employee],
      truckIds: [],
      driverIds: [],
      equipmentIds: [],
    });
    expect(data.jobs.find((item) => item.id === ID)?.checklist.map((item) => item.id)).toEqual(['done', 'photo']);
    data = advanceClock(data, 2 * 24 * 60);
    data = step(data, employee, { type: 'clockIn', jobId: ID });
    data = step(advanceClock(data, 60), employee, { type: 'clockOut', jobId: ID });
    // The photo is optional for this service, so the one required task is enough.
    const report: Command = { type: 'submitWorkReport', jobId: ID, date: '2026-12-17', quantity: 0, note: '' };
    data = step(data, employee, report);
    data = step(data, foreman, {
      type: 'verifyWorkReport',
      jobId: ID,
      userId: employee,
      date: '2026-12-17',
      comment: '',
    });
    expect(data.jobs.find((item) => item.id === ID)?.stage).toBe('in_progress');
    data = step(data, employee, { type: 'completeChecklistItem', jobId: ID, itemId: 'done' });
    expect(data.jobs.find((item) => item.id === ID)?.stage).toBe('submitted');
    data = step(data, owner, { type: 'closeJob', jobId: ID, comment: '' });
    expect(data.jobs.find((item) => item.id === ID)?.stage).toBe('completed');
    expect(data.jobs.find((item) => item.id === ID)?.pricingApproval).toBeUndefined();
  });
});
