import { describe, expect, it } from 'vitest';

import { PERSONA } from '../../data/catalog';
import { SCENARIO_JOB_ID as ID } from '../../data/requests';
import { buildStage, finishShifts } from '../../data/seed';
import { jobCosts } from '../reports';
import type { AppData, Command } from '../types';
import {
  assignmentsOf,
  awaitingVerification,
  jobProgress,
  outstandingOf,
  reportFlags,
  verifiedQuantity,
} from '../work';

import { advanceClock, apply } from './apply';

const { owner, foreman, employee, accounting } = PERSONA;
const hale = 'user-hale';
const DAY = '2026-12-17';

const jobOf = (data: AppData) => data.jobs.find((job) => job.id === ID)!;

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

const report = (quantity: number, note = 'Done for the day.', date = DAY): Command => ({
  type: 'submitWorkReport',
  jobId: ID,
  date,
  quantity,
  note,
});
const verify = (userId: string, date = DAY): Command => ({
  type: 'verifyWorkReport',
  jobId: ID,
  userId,
  date,
  comment: '',
});
const close = (justification?: string): Command => ({ type: 'closeJob', jobId: ID, comment: '', justification });

/** Day one is over: both employees have clocked their hours and nobody is on the clock. */
function dayOne(): AppData {
  let data = advanceClock(buildStage('dispatched'), 2 * 24 * 60);
  data = ok(data, employee, { type: 'clockIn', jobId: ID });
  data = ok(advanceClock(data, 8 * 60), employee, { type: 'clockOut', jobId: ID });
  return ok(data, foreman, { type: 'addCrewTime', jobId: ID, userId: hale, hours: 8 });
}

/** Finishes every checklist item, adding a finishing photo first. */
function finishChecklist(data: AppData): AppData {
  let next = ok(data, employee, { type: 'addEvidence', jobId: ID, label: 'Finished grade', image: 'grade' });
  for (const item of jobOf(next).checklist.filter((entry) => !entry.done)) {
    next = ok(next, employee, { type: 'completeChecklistItem', jobId: ID, itemId: item.id });
  }
  return next;
}

describe('assignments and work reports', () => {
  it('dispatch assigns each work day, sharing the loads across the crew', () => {
    const data = buildStage('dispatched');
    const mine = assignmentsOf(data, jobOf(data)).filter((item) => item.userId === employee);
    expect(mine.map((item) => item.targetQuantity)).toEqual([18, 18, 6]);
    expect(assignmentsOf(data, jobOf(data)).reduce((sum, item) => sum + item.targetQuantity, 0)).toBe(84);
  });

  it('accepts partial production without an override and calculates what is left', () => {
    let data = dayOne();
    data = ok(data, employee, report(10));
    data = ok(data, hale, report(12));
    data = ok(data, foreman, verify(employee));
    data = ok(data, foreman, verify(hale));
    expect(verifiedQuantity(data, jobOf(data))).toBe(22);
    expect(outstandingOf(data, jobOf(data)).remaining).toBe(62);
    expect(jobProgress(data, jobOf(data))).toBe(26.2);
    expect(jobOf(data).stage).toBe('in_progress');
  });

  it('lets one employee report while another is still on the clock', () => {
    let data = advanceClock(buildStage('dispatched'), 2 * 24 * 60);
    data = ok(data, employee, { type: 'clockIn', jobId: ID });
    data = ok(data, hale, { type: 'clockIn', jobId: ID });
    data = ok(advanceClock(data, 8 * 60), employee, { type: 'clockOut', jobId: ID });
    data = ok(data, employee, report(18));
    expect(blocked(data, hale, report(18))).toMatch(/Clock out/);
    expect(awaitingVerification(data, jobOf(data))).toHaveLength(1);
  });

  it('accepts zero loads only with an explanation', () => {
    const data = dayOne();
    expect(blocked(data, employee, report(0, 'no'))).toMatch(/Explain why/);
    const done = ok(data, employee, report(0, 'The truck broke down before loading.'));
    expect(done.workReports.at(-1)).toMatchObject({ quantity: 0, status: 'submitted' });
  });

  it('flags a missing photo and short hours instead of rejecting the report', () => {
    let data = dayOne();
    data = ok(data, hale, report(8));
    const filed = data.workReports.at(-1)!;
    expect(filed.evidenceMissing).toBe(true);
    expect(reportFlags(data, filed)).toEqual(expect.arrayContaining(['8 of 18 assigned loads', 'no photo']));
    expect(ok(data, foreman, verify(hale)).workReports.at(-1)?.status).toBe('verified');
  });

  it('never counts a quantity twice, and a returned report can be redone', () => {
    let data = dayOne();
    data = ok(data, employee, report(18));
    expect(blocked(data, employee, report(18))).toMatch(/already on record/);
    data = ok(data, foreman, {
      type: 'returnWorkReport',
      jobId: ID,
      userId: employee,
      date: DAY,
      comment: 'Count again',
    });
    expect(verifiedQuantity(data, jobOf(data))).toBe(0);
    data = ok(data, employee, report(16));
    data = ok(data, foreman, verify(employee));
    expect(verifiedQuantity(data, jobOf(data))).toBe(16);
  });

  it('keeps the daily truck limit and the assignment rules', () => {
    const data = dayOne();
    expect(blocked(data, employee, report(37))).toMatch(/at most 36/);
    expect(blocked(data, employee, report(5, 'x', '2026-12-30'))).toMatch(/no assignment/);
    expect(blocked(data, owner, report(5))).toMatch(/needs the/);
    expect(blocked(data, foreman, verify(employee))).toMatch(/no report waiting/);
  });

  it('only the Foreman or Owner verifies, never the employee', () => {
    const data = ok(dayOne(), employee, report(18));
    expect(blocked(data, employee, verify(employee))).toMatch(/needs the/);
    expect(blocked(data, accounting, verify(employee))).toMatch(/needs the/);
  });
});

describe('follow-up work and closure', () => {
  const partial = (): AppData => {
    let data = dayOne();
    data = ok(data, employee, report(10));
    data = ok(data, hale, report(12));
    data = ok(data, foreman, verify(employee));
    return ok(data, foreman, verify(hale));
  };

  it('lets the Owner schedule the loads nobody is assigned yet, with different people', () => {
    const data = partial();
    const follow = (userIds: string[], targetQuantity: number, date = '2026-12-21'): Command => ({
      type: 'assignFollowUp',
      jobId: ID,
      date,
      userIds,
      targetQuantity,
    });
    expect(blocked(data, foreman, follow(['user-reyes'], 14))).toMatch(/needs the/);
    expect(blocked(data, owner, follow(['user-reyes'], 15))).toMatch(/Only \d+ loads are unassigned/);
    expect(blocked(data, owner, follow([foreman], 5))).toMatch(/field employees/);
    const next = ok(data, owner, follow(['user-reyes'], 14));
    expect(next.assignments.at(-1)).toMatchObject({ userId: 'user-reyes', date: '2026-12-21', targetQuantity: 14 });
    expect(jobOf(next).dispatch?.employeeIds).toContain('user-reyes');
    expect(blocked(next, owner, follow(['user-reyes'], 5))).toMatch(/Only 0 loads are unassigned/);
  });

  it('blocks normal closure while work is outstanding; the Owner can close early with a reason', () => {
    const data = partial();
    expect(blocked(data, foreman, close())).toMatch(/needs the/);
    expect(blocked(data, owner, close())).toMatch(/still outstanding/);
    expect(blocked(data, owner, close('short'))).toMatch(/at least 10/);
    const done = ok(data, owner, close('Customer accepted the smaller excavation on site.'));
    expect(jobOf(done)).toMatchObject({ stage: 'completed' });
    expect(jobOf(done).completion?.override).toMatch(/smaller excavation/);
    expect(done.audit.some((event) => event.summary.includes('with work outstanding'))).toBe(true);
  });

  it('will not close while a report waits for review', () => {
    const data = ok(dayOne(), employee, report(18));
    expect(blocked(data, owner, close('Closing early for a good reason.'))).toMatch(/Verify or return/);
  });

  it('moves to ready-to-close once everything is verified, and back if a task is reopened', () => {
    let data = finishShifts(buildStage('in_progress'), ID);
    for (const item of data.workReports.filter((entry) => entry.jobId === ID)) {
      data = ok(data, foreman, verify(item.userId, item.date));
    }
    expect(jobOf(data).stage).toBe('submitted');
    data = ok(data, employee, { type: 'reopenChecklistItem', jobId: ID, itemId: 'area' });
    expect(jobOf(data).stage).toBe('in_progress');
    data = ok(data, employee, { type: 'completeChecklistItem', jobId: ID, itemId: 'area' });
    expect(jobOf(data).stage).toBe('submitted');
  });

  it('stays at on-site while required tasks are open even when every load is verified', () => {
    let data = dayOne();
    data = ok(data, employee, report(18));
    data = ok(data, foreman, verify(employee));
    expect(jobOf(data).stage).toBe('in_progress');
    expect(finishChecklist(data)).toBeTruthy();
  });

  it('closes normally, then invoicing works and costs use verified loads', () => {
    let data = finishShifts(buildStage('in_progress'), ID);
    for (const item of data.workReports.filter((entry) => entry.jobId === ID)) {
      data = ok(data, foreman, verify(item.userId, item.date));
    }
    expect(blocked(data, accounting, { type: 'prepareInvoice', jobId: ID })).toBeTruthy();
    data = ok(data, owner, close());
    expect(jobOf(data).completion?.override).toBeUndefined();
    expect(jobCosts(data, jobOf(data))!.actualCents).toBeGreaterThan(0);
    data = ok(data, accounting, { type: 'prepareInvoice', jobId: ID });
    expect(data.invoices.some((invoice) => invoice.jobId === ID)).toBe(true);
  });

  it('has no cost before anything is verified', () => {
    const data = dayOne();
    expect(jobCosts(data, jobOf(data))).toMatchObject({ actualCents: null, profitCents: null });
  });
});

describe('reassignment and the multi-day exit criterion', () => {
  it('moves or removes unreported work, never reported work', () => {
    const data = dayOne();
    const day2 = '2026-12-18';
    const move: Command = { type: 'reassignWork', jobId: ID, date: day2, fromUserId: employee, toUserId: 'user-reyes' };
    expect(blocked(data, foreman, move)).toMatch(/needs the/);
    const moved = ok(data, owner, move);
    expect(moved.assignments.some((a) => a.userId === 'user-reyes' && a.date === day2)).toBe(true);
    expect(moved.assignments.some((a) => a.userId === employee && a.date === day2)).toBe(false);
    expect(jobOf(moved).dispatch?.employeeIds).toContain('user-reyes');
    expect(blocked(moved, owner, move)).toMatch(/no assignment/);
    const removed = ok(data, owner, { type: 'reassignWork', jobId: ID, date: day2, fromUserId: hale });
    expect(outstandingOf(removed, jobOf(removed)).remaining).toBe(84);
    expect(blocked(data, owner, { ...move, date: DAY, toUserId: hale })).toMatch(/already has an assignment/);
    const reported = ok(data, employee, report(18));
    expect(blocked(reported, owner, { ...move, date: DAY })).toMatch(/already reported/);
  });

  it('several employees partly complete a job over several days without blocking daily approval', () => {
    let data = dayOne();
    data = ok(data, employee, report(10));
    data = ok(data, hale, report(12));
    data = ok(data, foreman, verify(employee));
    data = ok(data, foreman, verify(hale));
    expect(jobOf(data).stage).toBe('in_progress');
    expect(outstandingOf(data, jobOf(data)).remaining).toBe(62);
    // Day two: the Owner hands part of day two's work to a different person.
    data = ok(data, owner, {
      type: 'reassignWork',
      jobId: ID,
      date: '2026-12-18',
      fromUserId: employee,
      toUserId: 'user-reyes',
    });
    // The 14 loads missed on day one are scheduled for later, then every assignment is worked.
    data = ok(data, owner, {
      type: 'assignFollowUp',
      jobId: ID,
      date: '2026-12-28',
      userIds: [hale],
      targetQuantity: 14,
    });
    // Everything assigned is worked and then verified report by report.
    data = finishShifts(data, ID);
    for (const item of data.workReports.filter((entry) => entry.jobId === ID && entry.status === 'submitted')) {
      data = ok(data, foreman, verify(item.userId, item.date));
    }
    expect(outstandingOf(data, jobOf(data)).remaining).toBe(0);
    expect(jobOf(data).stage).toBe('submitted');
    data = ok(data, owner, close());
    expect(jobOf(data).completion?.override).toBeUndefined();
  });
});
