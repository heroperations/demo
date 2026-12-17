import { describe, expect, it } from 'vitest';

import { PERSONA } from '../../data/catalog';
import { SCENARIO_JOB_ID as ID } from '../../data/requests';
import { buildStage } from '../../data/seed';
import { crewFor, isInternalCrew } from '../subcontractors';
import type { AppData, Command } from '../types';
import { viewFor } from '../visibility';

import { advanceClock, apply } from './apply';

const { owner, foreman, employee, estimator } = PERSONA;
const DAY = '2026-12-17';

function ok(data: AppData, actor: string, command: Command): AppData {
  const result = apply(data, actor, command);
  if (!result.ok) throw new Error(`${command.type}: ${result.reason}`);
  return result.data;
}
function blocked(data: AppData, actor: string, command: Command): string {
  const before = JSON.stringify(data);
  const result = apply(data, actor, command);
  expect(JSON.stringify(data)).toBe(before);
  if (result.ok) throw new Error(`${command.type} should have been blocked`);
  return result.reason;
}

/** Approved work with the customer's acceptance recorded, so it can be scheduled. */
const accepted = (): AppData =>
  ok(
    ok(buildStage('approved'), owner, { type: 'recordCustomerDecision', jobId: ID, accepted: true, note: 'Go ahead' }),
    foreman,
    { type: 'confirmLocate', jobId: ID, ticket: 'TKT-48213' },
  );
const jobOf = (data: AppData) => data.jobs.find((job) => job.id === ID)!;
const schedule: Command = { type: 'schedule', jobId: ID, date: DAY, startTime: '07:00', truckCount: 2 };
const dispatchSub = (ids: string[]): Command => ({
  type: 'dispatch',
  jobId: ID,
  foremanId: foreman,
  employeeIds: ids,
  truckIds: [],
  driverIds: [],
  equipmentIds: [],
});

describe('subcontractor bids', () => {
  it('has two fictional companies whose crew are not part of the internal crew', () => {
    const data = buildStage('approved');
    expect(data.subcontractors).toHaveLength(2);
    const sub = data.users.filter((user) => user.subcontractorId);
    expect(sub).toHaveLength(4);
    expect(sub.some(isInternalCrew)).toBe(false);
    expect(crewFor(data, jobOf(data)).some((user) => user.subcontractorId)).toBe(false);
  });

  it('creates the same two simulated bids once, and only Owner may ask', () => {
    const data = buildStage('approved');
    expect(blocked(data, foreman, { type: 'requestBids', jobId: ID })).toMatch(/Owner/);
    const asked = ok(data, owner, { type: 'requestBids', jobId: ID });
    expect(asked.bids).toHaveLength(2);
    expect(asked.bids.every((bid) => bid.simulated && bid.status === 'open')).toBe(true);
    expect(blocked(asked, owner, { type: 'requestBids', jobId: ID })).toMatch(/already requested/);
    const again = ok(data, owner, { type: 'requestBids', jobId: ID });
    expect(again.bids.map((bid) => [bid.subcontractorId, bid.priceCents, bid.days])).toEqual(
      asked.bids.map((bid) => [bid.subcontractorId, bid.priceCents, bid.days]),
    );
  });

  it('refuses bids before the work is priced and approved', () => {
    expect(blocked(buildStage('analyzed'), owner, { type: 'requestBids', jobId: ID })).toMatch(/priced and approved/);
  });

  it('selects one bid, declines the rest and cannot be chosen twice', () => {
    const asked = ok(buildStage('approved'), owner, { type: 'requestBids', jobId: ID });
    const [first, second] = asked.bids;
    expect(blocked(asked, estimator, { type: 'selectBid', jobId: ID, bidId: first.id })).toMatch(/Owner/);
    const chosen = ok(asked, owner, { type: 'selectBid', jobId: ID, bidId: second.id });
    expect(chosen.bids.map((bid) => bid.status)).toEqual(['declined', 'selected']);
    expect(jobOf(chosen).outsourced?.subcontractorId).toBe(second.subcontractorId);
    expect(blocked(chosen, owner, { type: 'selectBid', jobId: ID, bidId: first.id })).toMatch(/already given/);
  });

  it('keeps bid prices and the award out of the Foreman view', () => {
    const asked = ok(buildStage('approved'), owner, { type: 'requestBids', jobId: ID });
    const chosen = ok(asked, owner, { type: 'selectBid', jobId: ID, bidId: asked.bids[0].id });
    const view = viewFor(chosen, 'foreman');
    expect(view.bids.every((bid) => bid.priceCents === 0)).toBe(true);
    expect(view.audit.some((event) => event.summary.startsWith('Gave '))).toBe(false);
    expect(viewFor(chosen, 'owner').bids.every((bid) => bid.priceCents > 0)).toBe(true);
  });
});

describe('outsourced work runs through the shared workflow', () => {
  const given = (): AppData => {
    const asked = ok(accepted(), owner, { type: 'requestBids', jobId: ID });
    return ok(asked, owner, { type: 'selectBid', jobId: ID, bidId: asked.bids[0].id });
  };
  const crew = (data: AppData) =>
    data.subcontractors.find((item) => item.id === jobOf(data).outsourced?.subcontractorId)!.crewIds;

  it('dispatches only the selected company\u2019s crew and holds none of ours', () => {
    const scheduled = ok(given(), owner, schedule);
    expect(blocked(scheduled, owner, dispatchSub([employee]))).toMatch(/selected subcontractor/);
    const other = scheduled.subcontractors.find((item) => item.id !== jobOf(scheduled).outsourced?.subcontractorId)!;
    expect(blocked(scheduled, owner, dispatchSub([other.crewIds[0]]))).toMatch(/selected subcontractor/);
    const sent = ok(scheduled, owner, dispatchSub(crew(scheduled)));
    expect(jobOf(sent).stage).toBe('dispatched');
    expect(jobOf(sent).dispatch?.truckIds).toEqual([]);
    expect(
      sent.assignments
        .filter((item) => item.jobId === ID && item.status === 'active')
        .every((item) => crew(sent).includes(item.userId)),
    ).toBe(true);
  });

  it('never sends a subcontractor crew on a job given to our own crew', () => {
    const scheduled = ok(accepted(), owner, schedule);
    expect(blocked(scheduled, owner, dispatchSub(['sub-redline-1']))).toMatch(/field employees/);
  });

  it('is reported by the subcontractor and verified internally, never self-verified', () => {
    const scheduled = ok(given(), owner, schedule);
    let data = ok(scheduled, owner, dispatchSub(crew(scheduled)));
    const [lead, mate] = crew(data);
    data = advanceClock(data, Math.ceil((Date.parse(`${DAY}T13:00:00.000Z`) - Date.parse(data.now)) / 60_000));
    data = ok(data, lead, { type: 'clockIn', jobId: ID });
    data = advanceClock(data, 240);
    data = ok(data, lead, { type: 'clockOut', jobId: ID });
    const mine = data.assignments.find(
      (item) => item.jobId === ID && item.userId === lead && item.status === 'active',
    )!;
    data = ok(data, lead, {
      type: 'submitWorkReport',
      jobId: ID,
      date: mine.date,
      quantity: mine.targetQuantity,
      note: 'Done',
    });
    expect(
      blocked(data, lead, { type: 'verifyWorkReport', jobId: ID, userId: lead, date: mine.date, comment: '' }),
    ).toMatch(/Foreman|Owner/);
    expect(blocked(data, mate, { type: 'closeJob', jobId: ID, comment: '' })).toMatch(/Owner/);
    data = ok(data, foreman, { type: 'verifyWorkReport', jobId: ID, userId: lead, date: mine.date, comment: '' });
    expect(data.workReports.find((item) => item.userId === lead)?.status).toBe('verified');
  });

  it('lets a job be given out only before dispatch', () => {
    const scheduled = ok(accepted(), owner, schedule);
    const dispatched = ok(scheduled, owner, {
      type: 'dispatch',
      jobId: ID,
      foremanId: foreman,
      employeeIds: [employee],
      truckIds: ['truck-1', 'truck-2'],
      driverIds: ['driver-1', 'driver-2'],
      equipmentIds: ['exc-320', 'skid-259'],
    });
    expect(blocked(dispatched, owner, { type: 'requestBids', jobId: ID })).toMatch(/priced and approved/);
  });
});
