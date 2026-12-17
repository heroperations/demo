import { describe, expect, it } from 'vitest';

import { EQUIPMENT, PERSONA } from '../../data/catalog';
import { SCENARIO_JOB_ID as ID } from '../../data/requests';
import { driversFor } from '../../data/scripts';
import { buildStage, createSeed, finishShifts, JUMP_TARGETS, SCENARIO_PLAN } from '../../data/seed';
import { progressOf } from '../checklist';
import { shortfalls } from '../completion';
import { computeEstimate } from '../estimate';
import { findings, gapsIn } from '../extract';
import { actualHours, jobCosts } from '../reports';
import { EROSION_LINE } from '../scope';
import type { AppData, Command, Inspection } from '../types';
import { dueDate, isStormDay, recommend } from '../weather';

import { advanceClock, apply } from './apply';

const { owner, estimator, foreman, employee, accounting } = PERSONA;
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

  it('never recommends a storm day and keeps the customer date', () => {
    const calm = recommend(estimate, false);
    const stormy = recommend(estimate, true);
    for (const [advice, risk] of [
      [calm, false],
      [stormy, true],
    ] as const) {
      expect(isStormDay(advice.date, risk)).toBe(false);
      expect(advice.finish <= dueDate('December 22')).toBe(true);
    }
    expect(calm).toMatchObject({ date: '2026-12-17', truckCount: 6, workDays: 3, avoidedStandbyCents: 0 });
    expect(stormy).toMatchObject({ date: '2026-12-18', delayDays: 1, avoidedStandbyCents: 570000 });
  });
});

describe('approval rules', () => {
  it('takes scope, then pricing, then financial approval, in that order', () => {
    const scoping = buildStage('estimated');
    expect(blocked(scoping, estimator, { type: 'submitPricing', jobId: ID, comment: '' })).toMatch(/approve the scope/);
    expect(blocked(scoping, owner, { type: 'approveFinancial', jobId: ID, comment: '' })).toMatch(/approve the scope/);
    const pricing = ok(scoping, foreman, { type: 'approveScope', jobId: ID, comment: 'Matches the site' });
    expect(jobOf(pricing).stage).toBe('pricing');
    expect(blocked(pricing, owner, { type: 'approveFinancial', jobId: ID, comment: '' })).toMatch(/submit the price/);
    const review = ok(pricing, estimator, { type: 'submitPricing', jobId: ID, comment: '' });
    expect(jobOf(review).stage).toBe('owner_review');
    expect(jobOf(ok(review, owner, { type: 'approveFinancial', jobId: ID, comment: '' })).stage).toBe('approved');
  });

  it('records the revision on all three approvals', () => {
    const job = jobOf(buildStage('approved'));
    expect([job.scopeApproval, job.pricingApproval, job.financialApproval].map((item) => item?.revision)).toEqual([
      job.revision,
      job.revision,
      job.revision,
    ]);
  });

  it.each(['pricing', 'owner_review', 'approved', 'scheduled'] as const)(
    'withdraws every approval when measurements change at %s',
    (stage) => {
      const data = ok(buildStage(stage), foreman, inspect({ lengthFt: 800 }));
      const job = jobOf(data);
      expect(job.stage).toBe('estimated');
      expect(job.scopeApproval ?? job.pricingApproval ?? job.financialApproval ?? job.schedule).toBeUndefined();
      expect(job.revision).toBe(2);
      expect(blocked(data, owner, { type: 'approveFinancial', jobId: ID, comment: '' })).toMatch(/Foreman/);
    },
  );

  it('withdraws approvals when the scope changes, but not for a note', () => {
    const approved = buildStage('approved');
    const noted = ok(approved, foreman, inspect({ notes: 'Gate code 4411' }));
    expect(jobOf(noted).stage).toBe('approved');
    const rescoped = ok(approved, owner, {
      type: 'updateScope',
      jobId: ID,
      scope: [...jobOf(approved).scope, 'Also remove the old slab'],
    });
    expect(jobOf(rescoped).stage).toBe('estimated');
  });

  it('keeps the scope approval when only the price changes', () => {
    const line = 'Haul away the old slab';
    const base = buildStage('estimated');
    const added = ok(base, owner, { type: 'updateScope', jobId: ID, scope: [...jobOf(base).scope, line] });
    const priced = ok(ok(added, foreman, { type: 'approveScope', jobId: ID, comment: '' }), estimator, {
      type: 'priceScopeLine',
      jobId: ID,
      line,
      amountCents: 90000,
    });
    const job = jobOf(priced);
    expect(job).toMatchObject({ stage: 'pricing', pricingApproval: undefined, financialApproval: undefined });
    expect(job.scopeApproval?.revision).toBe(job.revision);
  });

  it('lets a financial reviewer send the price back without losing the scope approval', () => {
    const returned = ok(buildStage('owner_review'), owner, {
      type: 'returnForRevision',
      jobId: ID,
      comment: 'Check the trucking',
    });
    const job = jobOf(returned);
    expect(job).toMatchObject({ stage: 'pricing', pricingApproval: undefined });
    expect(job.scopeApproval?.revision).toBe(job.revision);
    expect(jobOf(ok(returned, estimator, { type: 'submitPricing', jobId: ID, comment: '' })).stage).toBe(
      'owner_review',
    );
  });

  it('returns a rejected scope to planning and needs a new revision', () => {
    const returned = ok(buildStage('estimated'), foreman, {
      type: 'returnForRevision',
      jobId: ID,
      comment: 'The depth is wrong',
    });
    expect(jobOf(returned)).toMatchObject({ stage: 'analyzed', scopeApproval: undefined });
    const resaved = ok(returned, foreman, inspect({}));
    expect(jobOf(resaved)).toMatchObject({ stage: 'estimated', revision: 2 });
  });

  it('keeps the Foreman out of the price stages', () => {
    const note: Command = { type: 'returnForRevision', jobId: ID, comment: 'Too high' };
    expect(blocked(buildStage('pricing'), foreman, note)).toMatch(/is at "Pricing"/);
    expect(blocked(buildStage('estimated'), owner, note)).toMatch(/is at "Scope review"/);
  });
});

describe('operational guards', () => {
  const schedule: Command = { type: 'schedule', jobId: ID, date: '2026-12-17', startTime: '07:00', truckCount: 3 };

  it('cannot schedule or dispatch early', () => {
    expect(blocked(buildStage('owner_review'), owner, schedule)).toMatch(/scope, pricing and financial/);
    const early: Command = {
      type: 'dispatch',
      jobId: ID,
      foremanId: foreman,
      employeeIds: [employee],
      truckIds: ['truck-1'],
      driverIds: ['driver-1'],
      equipmentIds: ['exc-320'],
    };
    expect(blocked(buildStage('approved'), owner, early)).toMatch(/Record customer acceptance/i);
  });

  it('will not dispatch without a locate or a driver for every truck', () => {
    const scheduled = buildStage('scheduled');
    const send = (driverIds: string[]): Command => ({
      type: 'dispatch',
      jobId: ID,
      foremanId: foreman,
      employeeIds: [employee],
      truckIds: ['truck-1', 'truck-2', 'truck-3', 'truck-4', 'truck-5', 'truck-6'],
      driverIds,
      equipmentIds: ['exc-320', 'skid-259'],
    });
    const all = ['driver-1', 'driver-2', 'driver-3', 'driver-4', 'driver-5', 'driver-6'];
    expect(blocked(scheduled, owner, send(all))).toMatch(/utility locate/);
    const located = ok(scheduled, foreman, { type: 'confirmLocate', jobId: ID, ticket: 'TX811-1' });
    expect(blocked(located, owner, send(all.slice(1)))).toMatch(/one driver/);
    expect(jobOf(ok(located, owner, send(all))).stage).toBe('dispatched');
  });

  it('moves dispatched work for weather without reopening the price', () => {
    const data = ok(buildStage('dispatched'), owner, {
      type: 'schedule',
      jobId: ID,
      date: '2026-12-18',
      startTime: '07:00',
      truckCount: 6,
    });
    expect(jobOf(data)).toMatchObject({ stage: 'scheduled', dispatch: undefined });
    expect(jobOf(data).financialApproval?.revision).toBe(jobOf(data).revision);
  });

  it('lets the Foreman approve added scope, but the price waits until the Estimator prices it', () => {
    const before = jobOf(buildStage('estimated')).estimate!.totalCents;
    const line = 'Demolish the old slab';
    const added = ok(buildStage('estimated'), owner, {
      type: 'updateScope',
      jobId: ID,
      scope: [...jobOf(buildStage('estimated')).scope, line],
    });
    const pricing = ok(added, foreman, { type: 'approveScope', jobId: ID, comment: '' });
    expect(blocked(pricing, estimator, { type: 'submitPricing', jobId: ID, comment: '' })).toMatch(/Price or remove/);
    expect(blocked(pricing, foreman, { type: 'priceScopeLine', jobId: ID, line, amountCents: 420000 })).toMatch(
      /Estimator/,
    );
    const priced = ok(pricing, estimator, { type: 'priceScopeLine', jobId: ID, line, amountCents: 420000 });
    expect(jobOf(priced).estimate!.totalCents).toBeGreaterThan(before + 420000);
    ok(priced, estimator, { type: 'submitPricing', jobId: ID, comment: '' });
  });

  it('records a believable job: multiple days, capped loads, no overlapping time', () => {
    const done = buildStage('completed');
    expect(actualHours(done, ID)).toBe(45);
    expect(jobOf(done)).toMatchObject({ actualLoads: 84 });
    expect(Object.values(jobOf(done).loadLog!)).toEqual([36, 36, 12]);
    const working = buildStage('in_progress');
    expect(blocked(working, employee, { type: 'recordLoads', jobId: ID, loads: 37 })).toMatch(/at most 36/);
    const once = ok(advanceClock(working, 600), foreman, {
      type: 'addCrewTime',
      jobId: ID,
      userId: 'user-hale',
      hours: 8,
    });
    expect(blocked(once, foreman, { type: 'addCrewTime', jobId: ID, userId: 'user-hale', hours: 8 })).toMatch(
      /already has time/,
    );
  });

  it('finishes the remaining shifts with real commands', () => {
    const data = finishShifts(buildStage('in_progress'), ID);
    expect(jobOf(data)).toMatchObject({ stage: 'submitted', actualLoads: 84 });
    expect(actualHours(data, ID)).toBe(45);
  });

  it('rejects a truck already committed on that date', () => {
    const accepted = ok(buildStage('approved'), owner, {
      type: 'recordCustomerDecision',
      jobId: ID,
      accepted: true,
      note: '',
    });
    const located = ok(accepted, foreman, { type: 'confirmLocate', jobId: ID, ticket: 'TX811-1' });
    const data = ok(located, owner, {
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
      driverIds: ['driver-7'],
      equipmentIds: SCENARIO_PLAN.equipmentIds,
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
    expect(actualHours(data, ID)).toBeGreaterThanOrEqual(45);
    expect(jobCosts(data, jobOf(data))!.profitCents).toBeGreaterThan(0);
  });

  it.each([
    [accounting, { type: 'approveFinancial', jobId: ID, comment: '' }],
    [employee, { type: 'approveScope', jobId: ID, comment: '' }],
    [owner, { type: 'approveScope', jobId: ID, comment: '' }],
    [foreman, { type: 'approveFinancial', jobId: ID, comment: '' }],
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
    if (job.financialApproval) expect(job.scopeApproval?.revision).toBe(job.revision);
    const invoices = data.invoices.filter((item) => item.jobId === ID);
    expect(invoices.length).toBe(stage === 'invoiced' || stage === 'released' ? 1 : 0);
    expect(data.audit.length).toBeGreaterThan(10);
  });
});

describe('request reader', () => {
  it('reads every sample email back to the facts it was written from, with the source words', () => {
    const jobs = buildStage('received').jobs;
    for (const { request } of jobs) {
      const found = findings(request.body);
      const value = (field: string) => found.find((item) => item.field === field)?.value;
      expect([value('length'), value('width'), value('depth'), value('date')]).toEqual([
        `${request.lengthFt} ft`,
        `${request.widthFt} ft`,
        `${request.depthFt} ft`,
        request.requestedBy,
      ]);
      for (const item of found) expect(request.body).toContain(item.quote);
    }
    expect(new Set(jobs.map((job) => job.request.missing.join())).size).toBeGreaterThan(2);
  });

  it('lists only what the email leaves out', () => {
    expect(jobOf(buildStage('analyzed')).analysis!.missing).toEqual([
      'Soil report',
      'Utility locate confirmation',
      'Gate width at the access point',
    ]);
    expect(gapsIn('Dig 10 by 10 ft, 2 ft deep. The soil report is filed and we called 811.')).toEqual([]);
  });
});

describe('workflow integrity', () => {
  const lines = (data: AppData) => jobOf(data).scope;
  const rescope = (scope: string[]): Command => ({ type: 'updateScope', jobId: ID, scope });
  const approve = (override?: string): Command => ({ type: 'approveCompletion', jobId: ID, comment: '', override });

  it('will not let a priced scope line be removed or reworded', () => {
    const data = buildStage('estimated');
    const withoutHaul = lines(data).filter((line) => !/haul spoil off site$/i.test(line));
    expect(blocked(data, owner, rescope(withoutHaul))).toMatch(/part of the price/);
  });

  it('takes the silt fence out of the price with the erosion line', () => {
    const data = buildStage('estimated');
    const without = ok(data, owner, rescope(lines(data).filter((line) => line !== EROSION_LINE)));
    expect(jobOf(without).estimate!.totalCents).toBeLessThan(jobOf(data).estimate!.totalCents);
    expect(jobOf(without).estimate!.lines.find((line) => line.key === 'materials')!.detail).not.toMatch(/fence/);
  });

  it('needs the customer to accept before the first schedule, and lets them decline', () => {
    const approved = buildStage('approved');
    const schedule: Command = { type: 'schedule', jobId: ID, date: '2026-12-17', startTime: '07:00', truckCount: 6 };
    expect(blocked(approved, owner, schedule)).toMatch(/acceptance/);
    const accepted = ok(approved, owner, { type: 'recordCustomerDecision', jobId: ID, accepted: true, note: '' });
    expect(jobOf(ok(accepted, owner, schedule)).stage).toBe('scheduled');
    const declined = ok(approved, owner, {
      type: 'recordCustomerDecision',
      jobId: ID,
      accepted: false,
      note: 'Price is too high',
    });
    expect(jobOf(declined)).toMatchObject({ stage: 'pricing', financialApproval: undefined });
    expect(jobOf(declined).scopeApproval?.revision).toBe(jobOf(declined).revision);
    expect(jobOf(declined).returnNote).toMatch(/Customer declined: Price/);
    const changed = ok(accepted, foreman, inspect({ lengthFt: 140 }));
    expect(jobOf(changed).acceptance).toBeUndefined();
  });

  /** Finishes every checklist item, adding the required photo first. */
  const finishChecklist = (data: AppData): AppData => {
    let next = ok(data, employee, { type: 'addEvidence', jobId: ID, label: 'Finished grade', image: 'grade' });
    for (const item of jobOf(next).checklist) {
      next = ok(next, employee, { type: 'completeChecklistItem', jobId: ID, itemId: item.id });
    }
    return next;
  };

  /** Sixteen minutes on site, checklist finished, nothing hauled. */
  const barelyWorked = (): AppData => {
    let data = advanceClock(buildStage('dispatched'), 2 * 24 * 60);
    data = ok(data, employee, { type: 'clockIn', jobId: ID });
    data = ok(advanceClock(data, 16), employee, { type: 'clockOut', jobId: ID });
    data = finishChecklist(data);
    return ok(data, employee, { type: 'submitWork', jobId: ID, note: '' });
  };

  it('blocks a completion the record does not support', () => {
    const data = barelyWorked();
    expect(shortfalls(data, jobOf(data))).toHaveLength(2);
    expect(blocked(data, foreman, approve())).toMatch(/0 of 84 truck loads/);
    expect(blocked(data, foreman, approve('The crew told me it is done'))).toMatch(/Only the Owner/);
    expect(blocked(data, owner, approve('ok'))).toMatch(/at least 10/);
  });

  it('records the reason when the Owner accepts a shortfall', () => {
    const done = ok(barelyWorked(), owner, approve('Customer signed off on site'));
    expect(jobOf(done).completion?.override).toBe('Customer signed off on site');
    expect(done.audit.some((event) => event.summary.startsWith('Accepted a shortfall'))).toBe(true);
  });

  it('never reports an estimate as an actual cost', () => {
    const data = barelyWorked();
    expect(jobCosts(data, jobOf(data))).toMatchObject({ actualCents: null, profitCents: null });
    const complete = buildStage('completed');
    expect(shortfalls(complete, jobOf(complete))).toEqual([]);
    expect(jobCosts(complete, jobOf(complete))!.actualCents).toBeGreaterThan(0);
  });

  it('will not dispatch someone who is off or leave a priced machine behind', () => {
    const scheduled = ok(buildStage('scheduled'), foreman, { type: 'confirmLocate', jobId: ID, ticket: 'TX811-1' });
    const send = (employeeIds: string[], equipmentIds: string[]): Command => ({
      type: 'dispatch',
      jobId: ID,
      foremanId: foreman,
      employeeIds,
      truckIds: SCENARIO_PLAN.truckIds,
      driverIds: driversFor(SCENARIO_PLAN.truckIds),
      equipmentIds,
    });
    expect(blocked(scheduled, owner, send(['user-tran'], SCENARIO_PLAN.equipmentIds))).toMatch(/marked off/);
    expect(blocked(scheduled, owner, send([employee], ['roller-cs']))).toMatch(/price includes/);
  });
});

describe('checklist and progress', () => {
  const field = (): AppData => {
    let data = advanceClock(buildStage('dispatched'), 2 * 24 * 60);
    data = ok(data, employee, { type: 'clockIn', jobId: ID });
    return data;
  };
  const complete = (data: AppData, itemId: string): Command => ({ type: 'completeChecklistItem', jobId: ID, itemId });

  it('copies the template checklist onto the job at dispatch', () => {
    const data = buildStage('dispatched');
    expect(jobOf(data).checklist.map((item) => item.id)).toEqual(['area', 'grade', 'photo', 'site']);
    expect(progressOf(jobOf(data))).toBe(0);
  });

  it('calculates progress from the items done', () => {
    let data = field();
    data = ok(data, employee, complete(data, 'area'));
    expect(progressOf(jobOf(data))).toBe(25);
    data = ok(data, employee, { type: 'reopenChecklistItem', jobId: ID, itemId: 'area' });
    expect(progressOf(jobOf(data))).toBe(0);
  });

  it('needs a field photo before an evidence item can be done, and uses each photo once', () => {
    let data = field();
    // The photo taken at inspection is not field evidence.
    expect(blocked(data, employee, complete(data, 'photo'))).toMatch(/Add a photo/);
    data = ok(data, employee, { type: 'addEvidence', jobId: ID, label: 'Finished grade', image: 'grade' });
    data = ok(data, employee, complete(data, 'photo'));
    expect(jobOf(data).checklist.find((item) => item.id === 'photo')?.evidenceId).toBeTruthy();
  });

  it('blocks submitting with a required item open and names it', () => {
    let data = field();
    data = ok(advanceClock(data, 16), employee, { type: 'clockOut', jobId: ID });
    expect(blocked(data, employee, { type: 'submitWork', jobId: ID, note: '' })).toMatch(/Work area marked out/);
  });

  it('only the assigned crew can tick items, and the Foreman cannot', () => {
    const data = field();
    expect(blocked(data, foreman, complete(data, 'area'))).toBeTruthy();
    expect(blocked(data, employee, complete(data, 'nope'))).toMatch(/does not exist/);
  });

  it('sends the last required item back to the crew when work is returned', () => {
    const done = buildStage('submitted');
    expect(progressOf(jobOf(done))).toBe(100);
    const returned = ok(done, foreman, { type: 'returnWork', jobId: ID, comment: 'Edges not cleaned up' });
    expect(jobOf(returned).stage).toBe('in_progress');
    expect(progressOf(jobOf(returned))).toBe(75);
  });
});
