import { describe, expect, it } from 'vitest';

import { EQUIPMENT, PERSONA } from '../../data/catalog';
import { SCENARIO_JOB_ID as ID } from '../../data/requests';
import { buildStage, createSeed, JUMP_TARGETS, SCENARIO_PLAN } from '../../data/seed';
import { computeEstimate } from '../estimate';
import { actualHours, jobCosts } from '../reports';
import type { AppData, Command, Inspection } from '../types';
import { recommend } from '../weather';

import { apply } from './apply';

const { owner, foreman, employee, accounting } = PERSONA;
const site = SCENARIO_PLAN.inspection;
const jobOf = (data: AppData, id: string = ID) => data.jobs.find((job) => job.id === id)!;

function ok(data: AppData, actor: string, command: Command): AppData {
  const result = apply(data, actor, command);
  if (!result.ok) throw new Error(result.reason);
  return result.data;
}

function blocked(data: AppData, actor: string, command: Command): string {
  const before = JSON.stringify(data);
  const result = apply(data, actor, command);
  expect(JSON.stringify(data)).toBe(before);
  if (result.ok) throw new Error(`${command.type} should have been blocked`);
  return result.reason;
}

const inspect = (changes: Partial<Inspection>): Command => ({
  type: 'saveInspection',
  jobId: ID,
  inspection: { ...site, ...changes },
});

describe('excavation estimate', () => {
  const estimate = computeEstimate(site, EQUIPMENT);

  it('converts feet to cubic yards and rounds truckloads up', () => {
    expect(estimate).toMatchObject({ areaSqFt: 7200, bankYd3: 800, looseYd3: 1000, loads: 84, laborHours: 46 });
  });

  it('keeps money in integer cents that add up to the total', () => {
    expect(estimate.lines.every((line) => Number.isInteger(line.amountCents))).toBe(true);
    expect(estimate.lines.reduce((sum, line) => sum + line.amountCents, 0)).toBe(estimate.totalCents);
  });

  it('does not add a load for floating point noise', () => {
    // 12 yd³ loose is exactly one truck.
    const exact = computeEstimate({ ...site, lengthFt: 9.6, widthFt: 9, depthFt: 3 }, EQUIPMENT);
    expect(exact.loads).toBe(1);
  });

  it.each([0, -4, Number.NaN, 100000])('rejects a length of %s', (lengthFt) => {
    expect(() => computeEstimate({ ...site, lengthFt }, EQUIPMENT)).toThrow(/length/);
    expect(blocked(buildStage('analyzed'), foreman, inspect({ lengthFt }))).toMatch(/length/);
  });

  it('halves the truck allocation under weather risk', () => {
    expect(recommend(estimate, false).truckCount).toBe(6);
    const risky = recommend(estimate, true);
    expect(risky.truckCount).toBe(3);
    expect(risky.avoidedStandbyCents).toBeGreaterThan(0);
  });
});

describe('approval rules', () => {
  it('requires Foreman approval before Owner approval', () => {
    const data = buildStage('estimated');
    expect(blocked(data, owner, { type: 'ownerApprove', jobId: ID, comment: '' })).toMatch(/Foreman must approve/);
  });

  it('records the estimate revision on both approvals', () => {
    const job = jobOf(buildStage('approved'));
    expect([job.foremanApproval?.revision, job.ownerApproval?.revision]).toEqual([job.revision, job.revision]);
  });

  it.each(['owner_review', 'approved', 'scheduled'] as const)(
    'withdraws approvals when measurements change at %s',
    (stage) => {
      const data = ok(buildStage(stage), foreman, inspect({ lengthFt: 800 }));
      const job = jobOf(data);
      expect(job.stage).toBe('estimated');
      expect(job.foremanApproval ?? job.ownerApproval ?? job.schedule).toBeUndefined();
      expect(job.revision).toBe(2);
      expect(blocked(data, owner, { type: 'ownerApprove', jobId: ID, comment: '' })).toMatch(/Foreman/);
    },
  );

  it('withdraws approvals when the scope changes, but not for a note', () => {
    const approved = buildStage('approved');
    const noted = ok(approved, foreman, inspect({ notes: 'Gate code 4411' }));
    expect(jobOf(noted).stage).toBe('approved');
    const rescoped = ok(approved, owner, { type: 'updateScope', jobId: ID, scope: ['Also remove the old slab'] });
    expect(jobOf(rescoped).stage).toBe('estimated');
  });

  it('locks a dispatched job until the Owner opens a revision', () => {
    const data = buildStage('dispatched');
    expect(blocked(data, foreman, inspect({ lengthFt: 130 }))).toMatch(/open a revision/);
    const revised = ok(data, owner, { type: 'openRevision', jobId: ID, reason: 'Client enlarged the pad' });
    expect(jobOf(revised)).toMatchObject({ stage: 'analyzed', dispatch: undefined, schedule: undefined });
    expect(blocked(buildStage('in_progress'), owner, { type: 'openRevision', jobId: ID, reason: 'Too late' })).toMatch(
      /dispatched|Work has started|On site/,
    );
  });

  it('returns a rejected estimate and needs a new revision', () => {
    const returned = ok(buildStage('owner_review'), owner, {
      type: 'returnForRevision',
      jobId: ID,
      comment: 'Check the depth',
    });
    expect(jobOf(returned).stage).toBe('analyzed');
    const resaved = ok(returned, foreman, inspect({}));
    expect(jobOf(resaved)).toMatchObject({ stage: 'estimated', revision: 2 });
  });
});

describe('operational guards', () => {
  const schedule: Command = { type: 'schedule', jobId: ID, date: '2026-12-17', startTime: '07:00', truckCount: 3 };

  it('cannot schedule or dispatch early', () => {
    expect(blocked(buildStage('owner_review'), owner, schedule)).toMatch(/both approvals/);
    const early: Command = {
      type: 'dispatch',
      jobId: ID,
      foremanId: foreman,
      employeeIds: [employee],
      truckIds: ['truck-1'],
      equipmentIds: ['exc-320'],
    };
    expect(blocked(buildStage('approved'), owner, early)).toMatch(/Schedule the work/i);
  });

  it('rejects a truck already committed on that date', () => {
    const data = ok(buildStage('approved'), owner, {
      type: 'schedule',
      jobId: ID,
      date: '2026-12-15',
      startTime: '07:00',
      truckCount: 1,
    });
    const clash: Command = {
      type: 'dispatch',
      jobId: ID,
      foremanId: foreman,
      employeeIds: [employee],
      truckIds: ['truck-7'],
      equipmentIds: ['exc-320'],
    };
    expect(blocked(data, owner, clash)).toMatch(/already assigned to REQ-2038/);
  });

  it('prevents double clock-ins, short shifts and unassigned workers', () => {
    const data = buildStage('in_progress');
    expect(blocked(data, employee, { type: 'clockIn', jobId: ID })).toMatch(/already clocked in/);
    expect(blocked(data, employee, { type: 'clockOut', jobId: ID })).toMatch(/15 minutes/);
    expect(blocked(data, employee, { type: 'clockIn', jobId: 'job-2038' })).toMatch(/not assigned/);
    expect(blocked(buildStage('dispatched'), employee, { type: 'clockOut', jobId: ID })).toMatch(/not clocked in/);
    expect(blocked(data, employee, { type: 'submitWork', jobId: ID, note: '' })).toMatch(/clock out/);
  });

  it('does not open clock-in before the work day', () => {
    expect(blocked(buildStage('dispatched'), employee, { type: 'clockIn', jobId: ID })).toMatch(/scheduled for/);
  });

  it('cannot invoice before completion is reviewed', () => {
    for (const stage of ['received', 'approved', 'dispatched', 'submitted'] as const) {
      expect(blocked(buildStage(stage), accounting, { type: 'prepareInvoice', jobId: ID })).toBeTruthy();
    }
  });

  it('creates one invoice and releases it once', () => {
    const drafted = buildStage('invoiced');
    expect(blocked(drafted, accounting, { type: 'prepareInvoice', jobId: ID })).toMatch(/already exists/);
    const invoice = drafted.invoices.find((item) => item.jobId === ID)!;
    const release: Command = { type: 'releaseInvoice', invoiceId: invoice.id };
    expect(blocked(drafted, accounting, release)).toMatch(/Owner/);
    const released = ok(drafted, owner, release);
    expect(blocked(released, owner, release)).toMatch(/already been released/);
  });

  it('bills exactly the approved estimate', () => {
    const data = buildStage('invoiced');
    const invoice = data.invoices.find((item) => item.jobId === ID)!;
    expect(invoice.totalCents).toBe(jobOf(data).estimate!.totalCents);
    expect(invoice.lines.reduce((sum, line) => sum + line.amountCents, 0)).toBe(invoice.totalCents);
  });

  it('computes actual hours from time entries', () => {
    const data = buildStage('completed');
    expect(actualHours(data, ID)).toBeGreaterThan(40);
    expect(jobCosts(data, jobOf(data))!.profitCents).toBeGreaterThan(0);
  });

  it.each([
    [accounting, { type: 'ownerApprove', jobId: ID, comment: '' }],
    [employee, { type: 'foremanApprove', jobId: ID, comment: '' }],
    [owner, { type: 'foremanApprove', jobId: ID, comment: '' }],
    [foreman, { type: 'ownerApprove', jobId: ID, comment: '' }],
    [employee, { type: 'analyze', jobId: ID }],
    ['nobody', { type: 'analyze', jobId: ID }],
  ] as [string, Command][])('refuses %s performing %o', (actor, command) => {
    blocked(buildStage('estimated'), actor, command);
  });
});

describe('demo states', () => {
  it('seeds jobs at several stages without the scenario job', () => {
    const seed = createSeed();
    expect(jobOf(seed)).toBeUndefined();
    expect(new Set(seed.jobs.map((job) => job.stage)).size).toBe(6);
  });

  it.each(JUMP_TARGETS)('builds a valid state at %s', (stage) => {
    const data = buildStage(stage);
    const job = jobOf(data);
    expect(job.stage).toBe(stage);
    if (job.ownerApproval) expect(job.foremanApproval?.revision).toBe(job.revision);
    const invoices = data.invoices.filter((item) => item.jobId === ID);
    expect(invoices.length).toBe(stage === 'invoiced' || stage === 'released' ? 1 : 0);
    expect(data.audit.length).toBeGreaterThan(10);
  });
});
