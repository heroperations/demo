import { describe, expect, it } from 'vitest';

import { COMMUNITY_ID, PERSONA, SERVICE_IDS } from '../../data/catalog';
import { createSeed } from '../../data/seed';
import { campaignStats } from '../campaign';
import { serviceCost } from '../reports';
import type { AppData, Command, ResidentCommand } from '../types';
import { viewFor } from '../visibility';

import { advanceClock, apply, applyResident } from './apply';
import { findHousehold } from './resident';

const { owner, foreman, employee, accounting } = PERSONA;

function resident(data: AppData, command: ResidentCommand): AppData {
  const result = applyResident(data, command);
  if (!result.ok) throw new Error(`${command.type}: ${result.reason}`);
  return result.data;
}
function residentBlocked(data: AppData, command: ResidentCommand): string {
  const before = JSON.stringify(data);
  const result = applyResident(data, command);
  expect(JSON.stringify(data)).toBe(before);
  if (result.ok) throw new Error(`${command.type} should have been blocked`);
  return result.reason;
}
function ok(data: AppData, actor: string, command: Command): AppData {
  const result = apply(data, actor, command);
  if (!result.ok) throw new Error(`${command.type}: ${result.reason}`);
  return result.data;
}
function blocked(data: AppData, actor: string, command: Command): string {
  const result = apply(data, actor, command);
  if (result.ok) throw new Error(`${command.type} should have been blocked`);
  return result.reason;
}

const ALEX = { communityId: COMMUNITY_ID, name: 'Alex Rivera', address: '12 Maple Court', phone: '(214) 555-0101' };
const register = (data: AppData): AppData => resident(data, { type: 'registerResident', ...ALEX });
const request = (householdId = 'hh-1'): ResidentCommand => ({
  type: 'requestService',
  householdId,
  serviceId: SERVICE_IDS.snow,
});
const invoicesOf = (data: AppData) =>
  data.invoices.filter((invoice) => data.jobs.find((job) => job.id === invoice.jobId)?.householdId);
const jobsOf = (data: AppData, householdId = 'hh-1') => data.jobs.filter((job) => job.householdId === householdId);

/** Schedules, dispatches, works and closes the household's open job. */
function serve(start: AppData, jobId: string): AppData {
  const date = start.now.slice(0, 10);
  let data = ok(start, owner, { type: 'schedule', jobId, date, startTime: '06:00', truckCount: 0 });
  data = ok(data, owner, {
    type: 'dispatch',
    jobId,
    foremanId: foreman,
    employeeIds: [employee],
    truckIds: [],
    driverIds: [],
    equipmentIds: [],
  });
  data = ok(data, employee, { type: 'clockIn', jobId });
  data = ok(advanceClock(data, 60), employee, { type: 'clockOut', jobId });
  data = ok(data, employee, { type: 'addEvidence', jobId, label: 'Before', image: 'site', category: 'Before' });
  data = ok(data, employee, { type: 'completeChecklistItem', jobId, itemId: 'before' });
  for (const itemId of ['drive', 'access', 'inspect']) {
    data = ok(data, employee, { type: 'completeChecklistItem', jobId, itemId });
  }
  data = ok(data, employee, { type: 'addEvidence', jobId, label: 'After', image: 'grade', category: 'Finished' });
  data = ok(data, employee, { type: 'completeChecklistItem', jobId, itemId: 'after' });
  data = ok(data, employee, { type: 'submitWorkReport', jobId, date, quantity: 0, note: '' });
  data = ok(data, foreman, { type: 'verifyWorkReport', jobId, userId: employee, date, comment: '' });
  return ok(data, owner, { type: 'closeJob', jobId, comment: '' });
}

describe('resident verification', () => {
  it('matches name, address and the first phone digits to the roster', () => {
    const data = createSeed();
    expect(findHousehold(data, COMMUNITY_ID, ' alex  rivera ', '12 maple court', '2145550101')?.id).toBe('hh-1');
    expect(residentBlocked(data, { type: 'registerResident', ...ALEX, phone: '999-555-0101' })).toMatch(
      /Verification required/,
    );
    expect(residentBlocked(data, { type: 'registerResident', ...ALEX, name: 'Someone Else' })).toMatch(
      /Verification required/,
    );
    expect(register(data).households.find((item) => item.id === 'hh-1')?.registered).toBe(true);
  });

  it('blocks a request from an unverified resident', () => {
    expect(residentBlocked(createSeed(), request())).toMatch(/Verification required/);
  });
});

describe('complimentary first service and paid repeats', () => {
  it('makes the first request complimentary and the next one standard price', () => {
    let data = register(createSeed());
    data = resident(data, request());
    const [first] = jobsOf(data);
    expect(first).toMatchObject({ stage: 'approved', servicePrice: { cents: 0, complimentary: true } });
    expect(data.households[0].complimentaryJobId).toBe(first.id);
    expect(residentBlocked(data, request())).toMatch(/already have an open request/);
    data = serve(data, first.id);
    expect(jobsOf(data)[0].stage).toBe('released');
    expect(invoicesOf(data)).toHaveLength(0);
    expect(data.audit[0].summary).toMatch(/complimentary service, no invoice|Closed/);
    data = resident(data, request());
    const second = jobsOf(data)[1];
    expect(second.servicePrice).toEqual({ cents: 6500, complimentary: false });
  });

  it('invoices a paid repeat service once, at the configured price', () => {
    let data = register(createSeed());
    data = resident(data, request());
    data = serve(data, jobsOf(data)[0].id);
    data = resident(data, request());
    const paid = jobsOf(data)[1];
    data = serve(advanceClock(data, 24 * 60), paid.id);
    expect(jobsOf(data)[1].stage).toBe('completed');
    expect(blocked(data, foreman, { type: 'prepareInvoice', jobId: paid.id })).toMatch(/needs the/);
    data = ok(data, accounting, { type: 'prepareInvoice', jobId: paid.id });
    expect(invoicesOf(data)[0]).toMatchObject({ totalCents: 6500, status: 'draft' });
    expect(blocked(data, accounting, { type: 'prepareInvoice', jobId: paid.id })).toMatch(/already exists/);
    data = ok(data, owner, { type: 'releaseInvoice', invoiceId: invoicesOf(data)[0].id });
    expect(jobsOf(data)[1].stage).toBe('released');
  });

  it('keeps each household entitlement separate', () => {
    let data = register(createSeed());
    data = resident(data, {
      type: 'registerResident',
      ...ALEX,
      name: 'Jamie Cho',
      address: '14 Maple Court',
      phone: '469',
    });
    data = resident(data, request('hh-1'));
    data = resident(data, request('hh-2'));
    expect([...jobsOf(data, 'hh-1'), ...jobsOf(data, 'hh-2')].every((job) => job.servicePrice?.complimentary)).toBe(
      true,
    );
  });
});

describe('service rules', () => {
  const ready = (): { data: AppData; jobId: string } => {
    const data = resident(register(createSeed()), request());
    return { data, jobId: jobsOf(data)[0].id };
  };

  it('needs no estimate, approvals, trucks or locate', () => {
    const { data, jobId } = ready();
    expect(
      blocked(data, owner, { type: 'schedule', jobId, date: data.now.slice(0, 10), startTime: '06:00', truckCount: 2 }),
    ).toMatch(/no trucks/);
    const scheduled = ok(data, owner, {
      type: 'schedule',
      jobId,
      date: data.now.slice(0, 10),
      startTime: '06:00',
      truckCount: 0,
    });
    expect(scheduled.jobs.find((job) => job.id === jobId)?.stage).toBe('scheduled');
  });

  it('blocks assigning a crew member who is off', () => {
    const { data, jobId } = ready();
    const scheduled = ok(data, owner, {
      type: 'schedule',
      jobId,
      date: data.now.slice(0, 10),
      startTime: '06:00',
      truckCount: 0,
    });
    expect(
      blocked(scheduled, owner, {
        type: 'dispatch',
        jobId,
        foremanId: foreman,
        employeeIds: ['user-tran'],
        truckIds: [],
        driverIds: [],
        equipmentIds: [],
      }),
    ).toMatch(/marked off/);
  });

  it('blocks closure until the before and after photos and tasks are done', () => {
    let { data } = ready();
    const jobId = jobsOf(data)[0].id;
    const date = data.now.slice(0, 10);
    data = ok(data, owner, { type: 'schedule', jobId, date, startTime: '06:00', truckCount: 0 });
    data = ok(data, owner, {
      type: 'dispatch',
      jobId,
      foremanId: foreman,
      employeeIds: [employee],
      truckIds: [],
      driverIds: [],
      equipmentIds: [],
    });
    data = ok(data, employee, { type: 'clockIn', jobId });
    expect(blocked(data, employee, { type: 'completeChecklistItem', jobId, itemId: 'before' })).toMatch(/photo/i);
    data = ok(advanceClock(data, 60), employee, { type: 'clockOut', jobId });
    data = ok(data, employee, { type: 'submitWorkReport', jobId, date, quantity: 0, note: '' });
    data = ok(data, foreman, { type: 'verifyWorkReport', jobId, userId: employee, date, comment: '' });
    expect(blocked(data, owner, { type: 'closeJob', jobId, comment: '' })).toMatch(/outstanding|reason/);
  });

  it('keeps prices from the Foreman', () => {
    const { data } = ready();
    const paid = resident(serve(data, jobsOf(data)[0].id), request());
    expect(jobsOf(viewFor(paid, 'foreman'))[1].servicePrice?.cents).toBe(0);
    expect(viewFor(paid, 'foreman').services.every((item) => !item.priceCents)).toBe(true);
    expect(jobsOf(viewFor(paid, 'accounting'))[1].servicePrice?.cents).toBe(6500);
  });
});

const requestOf = (serviceId: string, householdId = 'hh-1'): ResidentCommand => ({
  type: 'requestService',
  householdId,
  serviceId,
});

/** Dispatches a household's open job to the crew and leaves it in progress with one hour recorded. */
function startWork(start: AppData, jobId: string): AppData {
  const date = start.now.slice(0, 10);
  let data = ok(start, owner, { type: 'schedule', jobId, date, startTime: '06:00', truckCount: 0 });
  data = ok(data, owner, {
    type: 'dispatch',
    jobId,
    foremanId: foreman,
    employeeIds: [employee],
    truckIds: [],
    driverIds: [],
    equipmentIds: [],
  });
  data = ok(data, employee, { type: 'clockIn', jobId });
  return ok(advanceClock(data, 120), employee, { type: 'clockOut', jobId });
}

describe('residential service catalog', () => {
  it('offers driveway clearing, landscaping and yard maintenance at sample prices', () => {
    const data = createSeed();
    const offered = data.communities[0].serviceIds.map((id) => data.services.find((s) => s.id === id)!);
    expect(offered.map((s) => [s.name, s.priceCents])).toEqual([
      ['Driveway clearing (snow)', 6500],
      ['Landscaping visit', 8500],
      ['Yard maintenance', 5500],
    ]);
  });

  it.each([SERVICE_IDS.snow, SERVICE_IDS.landscape, SERVICE_IDS.yard])(
    'gives the one complimentary service to whichever service is asked for first (%s)',
    (serviceId) => {
      let data = register(createSeed());
      data = resident(data, requestOf(serviceId));
      expect(jobsOf(data)[0].servicePrice).toEqual({ cents: 0, complimentary: true });
      // Used up for every service, so any other request is paid.
      const other = [SERVICE_IDS.snow, SERVICE_IDS.landscape, SERVICE_IDS.yard].find((id) => id !== serviceId)!;
      data = resident(data, requestOf(other));
      expect(jobsOf(data)[1].servicePrice?.complimentary).toBe(false);
      expect(residentBlocked(data, requestOf(serviceId))).toMatch(/already have an open request/);
    },
  );

  it('prices each paid service from the catalog', () => {
    let data = register(createSeed());
    data = resident(data, requestOf(SERVICE_IDS.snow));
    data = resident(data, requestOf(SERVICE_IDS.landscape));
    data = resident(data, requestOf(SERVICE_IDS.yard));
    expect(jobsOf(data).map((job) => job.servicePrice?.cents)).toEqual([0, 8500, 5500]);
  });
});

describe('before and after photos', () => {
  it('accepts a photo item only with a photo of its own category', () => {
    let data = register(createSeed());
    data = resident(data, requestOf(SERVICE_IDS.landscape));
    const jobId = jobsOf(data)[0].id;
    data = startWork(data, jobId);
    data = ok(data, employee, { type: 'addEvidence', jobId, label: 'Mid-work', image: 'trench', category: 'Progress' });
    expect(blocked(data, employee, { type: 'completeChecklistItem', jobId, itemId: 'before' })).toMatch(/Before/);
    expect(blocked(data, employee, { type: 'completeChecklistItem', jobId, itemId: 'after' })).toMatch(/Finished/);
    data = ok(data, employee, { type: 'addEvidence', jobId, label: 'Before', image: 'site', category: 'Before' });
    data = ok(data, employee, { type: 'completeChecklistItem', jobId, itemId: 'before' });
    const job = data.jobs.find((item) => item.id === jobId)!;
    const used = job.evidence.find((e) => e.id === job.checklist.find((i) => i.id === 'before')?.evidenceId);
    expect(used?.category).toBe('Before');
    // The finished photo cannot be used as the before photo.
    data = ok(data, employee, { type: 'addEvidence', jobId, label: 'Done', image: 'grade', category: 'Finished' });
    const finished = data.jobs.find((item) => item.id === jobId)!.evidence.at(-1)!;
    expect(
      blocked(data, employee, { type: 'completeChecklistItem', jobId, itemId: 'before', evidenceId: finished.id }),
    ).toMatch(/already done|categorised/);
  });
});

describe('complimentary expense and campaign figures', () => {
  it('records the cost of a complimentary visit from recorded hours without charging or invoicing', () => {
    let data = register(createSeed());
    data = resident(data, requestOf(SERVICE_IDS.snow));
    const job = jobsOf(data)[0];
    expect(serviceCost(data, job)).toBeNull();
    data = serve(data, job.id);
    const closed = jobsOf(data)[0];
    // About one recorded hour at the sample labor rate of $78.00.
    const cost = serviceCost(data, closed)!;
    expect(cost).toBeGreaterThanOrEqual(7800);
    expect(cost).toBeLessThan(8400);
    expect(closed.servicePrice).toEqual({ cents: 0, complimentary: true });
    expect(invoicesOf(data)).toHaveLength(0);
    expect(campaignStats(data)).toMatchObject({ complimentaryUsed: 1, costAbsorbedCents: cost, invoicedCents: 0 });
  });

  it('shows billed revenue and a labelled illustration, with no money for roles that may not see it', () => {
    let data = register(createSeed());
    data = resident(data, requestOf(SERVICE_IDS.snow));
    data = serve(data, jobsOf(data)[0].id);
    data = resident(data, requestOf(SERVICE_IDS.yard));
    const stats = campaignStats(data);
    // Registered households times the average of 65, 85 and 55 dollars.
    expect(stats.illustrationCents).toBe(Math.round((6500 + 8500 + 5500) / 3) * stats.registered);
    expect(stats.rows.find((row) => row.id === 'hh-1')).toMatchObject({
      requests: 2,
      complimentaryUsed: true,
      paid: 1,
      lastService: 'Yard maintenance',
    });
    for (const role of ['foreman', 'employee'] as const) {
      const view = viewFor(data, role);
      expect(view.jobs.flatMap((job) => (job.servicePrice ? [job.servicePrice.cents] : []))).toEqual([0, 0]);
      expect(view.services.every((service) => !service.priceCents)).toBe(true);
      expect(campaignStats(view).illustrationCents).toBe(0);
    }
  });
});
