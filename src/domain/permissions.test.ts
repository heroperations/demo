import { describe, expect, it } from 'vitest';

import { PERSONA, SERVICE_IDS } from '../data/catalog';
import { SCENARIO_JOB_ID as ID } from '../data/requests';
import { buildStage, createSeed } from '../data/seed';

import { can, canSee, COMMAND_CAPABILITY, ROLES, rolesForModule, rolesWith } from './permissions';
import { templateOf } from './services';
import type { AppData, Command, Role } from './types';
import { apply } from './workflow/apply';

const { owner, estimator, foreman, employee } = PERSONA;

/** Who could run each command before roles became a configurable table. Behavior must not change. */
const WHO: Record<Command['type'], Role[]> = {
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
  returnForRevision: ['owner', 'foreman'],
  schedule: ['owner'],
  dispatch: ['owner'],
  openRevision: ['owner'],
  clockIn: ['employee'],
  clockOut: ['employee'],
  updateProgress: ['employee'],
  recordLoads: ['foreman', 'employee'],
  addCrewTime: ['foreman'],
  submitWork: ['employee'],
  approveCompletion: ['owner', 'foreman'],
  returnWork: ['owner', 'foreman'],
  prepareInvoice: ['accounting'],
  releaseInvoice: ['owner'],
};

describe('capability permissions', () => {
  const data = createSeed();

  it('grants every command to the same roles as before', () => {
    for (const [type, roles] of Object.entries(WHO)) {
      const held = ROLES.filter((role) => can(data, role, COMMAND_CAPABILITY[type as Command['type']]));
      expect(held.sort(), type).toEqual([...roles].sort());
    }
  });

  it('gives the Estimator no state changes yet, but the pricing screens', () => {
    expect(Object.values(COMMAND_CAPABILITY).some((capability) => can(data, 'estimator', capability))).toBe(false);
    expect(canSee(data, 'estimator', 'estimates')).toBe(true);
    expect(canSee(data, 'estimator', 'invoices')).toBe(false);
    expect(rolesForModule(data, 'estimates')).toContain('estimator');
  });

  it('rejects an Estimator command with the roles that could run it', () => {
    const result = apply(buildStage('estimated'), estimator, { type: 'foremanApprove', jobId: ID, comment: 'x' });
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
      foremanApproval: undefined,
      ownerApproval: undefined,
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
    expect(!result.ok && result.reason).toMatch(/both approvals/);
  });

  it('lets a standard service skip the approval chain and the locate', () => {
    let data = bare(SERVICE_IDS.driveway);
    const scheduled = apply(data, owner, schedule);
    if (!scheduled.ok) throw new Error(scheduled.reason);
    data = scheduled.data;
    const dispatched = apply(data, owner, {
      type: 'dispatch',
      jobId: ID,
      foremanId: foreman,
      employeeIds: [employee],
      truckIds: ['truck-1'],
      driverIds: ['driver-1'],
      equipmentIds: ['exc-320', 'skid-259'],
    });
    expect(dispatched.ok).toBe(true);
  });
});
