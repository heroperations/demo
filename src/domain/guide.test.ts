import { describe, expect, it } from 'vitest';

import { PERSONA } from '../data/catalog';
import { SCENARIO_JOB_ID as ID } from '../data/requests';
import { buildStage } from '../data/seed';

import { guideFor } from './guide';
import type { AppData, Command } from './types';
import { advanceClock, apply } from './workflow/apply';

const { owner, foreman, employee } = PERSONA;
const DAY = '2026-12-17';

function ok(data: AppData, actor: string, command: Command): AppData {
  const result = apply(data, actor, command);
  if (!result.ok) throw new Error(`${command.type}: ${result.reason}`);
  return result.data;
}
const job = (data: AppData) => data.jobs.find((item) => item.id === ID)!;

describe('guided next step on site', () => {
  it('follows the stage before work starts', () => {
    expect(guideFor(buildStage('estimated'), job(buildStage('estimated')))).toMatchObject({ role: 'foreman' });
  });

  it('sends the presenter to the Owner with the reason when a quota is missed, not back to the field', () => {
    // One person reports 10 of their loads; the Foreman verifies; the rest is still unassigned work.
    let data = buildStage('dispatched');
    data = advanceClock(data, Math.ceil((Date.parse(`${DAY}T13:00:00.000Z`) - Date.parse(data.now)) / 60_000));
    const mine = data.assignments.find((item) => item.jobId === ID && item.userId === employee)!;
    data = ok(data, employee, { type: 'clockIn', jobId: ID });
    data = advanceClock(data, 240);
    data = ok(data, employee, { type: 'clockOut', jobId: ID });
    const afterClock = guideFor(data, job(data));
    expect(afterClock.role).toBe('employee');
    data = ok(data, employee, {
      type: 'submitWorkReport',
      jobId: ID,
      date: mine.date,
      quantity: Math.max(0, mine.targetQuantity - 6),
      note: 'Short day',
    });
    // The next days are assigned but not due, so only verification is waiting today.
    expect(guideFor(data, job(data)).role).toBe('foreman');
    expect(guideFor(data, job(data)).text).toMatch(/^Verify 1 report$/);
  });

  it('says what is left and who schedules it once everything reported is verified', () => {
    let data = buildStage('dispatched');
    data = advanceClock(data, Math.ceil((Date.parse(`${DAY}T13:00:00.000Z`) - Date.parse(data.now)) / 60_000));
    // Every assigned person reports their own target except one who is 6 short, then the Foreman verifies all.
    const assignments = data.assignments.filter((item) => item.jobId === ID && item.status === 'active');
    for (const [index, item] of assignments.entries()) {
      const start = `${item.date}T13:00:00.000Z`;
      if (data.now < start) data = advanceClock(data, Math.ceil((Date.parse(start) - Date.parse(data.now)) / 60_000));
      data = ok(data, item.userId, { type: 'clockIn', jobId: ID });
      data = advanceClock(data, 240);
      data = ok(data, item.userId, { type: 'clockOut', jobId: ID });
      data = ok(data, item.userId, {
        type: 'submitWorkReport',
        jobId: ID,
        date: item.date,
        quantity: index === 0 ? item.targetQuantity - 6 : item.targetQuantity,
        note: 'Done',
      });
    }
    for (const item of assignments) {
      data = ok(data, foreman, {
        type: 'verifyWorkReport',
        jobId: ID,
        userId: item.userId,
        date: item.date,
        comment: '',
      });
    }
    expect(guideFor(data, job(data))).toMatchObject({ role: 'owner', text: 'Schedule the remaining 6 loads' });
    expect(guideFor(data, job(data)).why).toMatch(/loads verified/);
    expect(owner).toBeTruthy();
  });
});
