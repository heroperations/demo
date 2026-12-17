import { describe, expect, it } from 'vitest';

import type { AppData, Command } from '../domain/types';
import { advanceClock, apply } from '../domain/workflow/apply';

import { PERSONA } from './catalog';
import { SCENARIO_JOB_ID as ID } from './requests';
import { buildStage } from './seed';
import { simulateCrew } from './simulate';

const { employee, foreman } = PERSONA;

function ok(data: AppData, actor: string, command: Command): AppData {
  const result = apply(data, actor, command);
  if (!result.ok) throw new Error(`${command.type}: ${result.reason}`);
  return result.data;
}

/** The guided demonstration, with one employee having clocked in and reported by hand on the first work day. */
function handDay(guided = true): AppData {
  let data = { ...advanceClock(buildStage('dispatched'), 2 * 24 * 60), guidedDemo: guided };
  data = ok(data, employee, { type: 'clockIn', jobId: ID });
  data = ok(advanceClock(data, 8 * 60), employee, { type: 'clockOut', jobId: ID });
  return ok(data, employee, {
    type: 'submitWorkReport',
    jobId: ID,
    date: '2026-12-17',
    quantity: 10,
    note: 'Entered by hand.',
  });
}

const jobOf = (data: AppData) => data.jobs.find((job) => job.id === ID)!;

describe('guided crew simulation', () => {
  it('does nothing outside guided demo mode or before anything was done by hand', () => {
    const plain = handDay(false);
    expect(simulateCrew(plain, ID)).toBe(plain);
    const fresh = { ...advanceClock(buildStage('dispatched'), 2 * 24 * 60), guidedDemo: true };
    expect(simulateCrew(fresh, ID)).toBe(fresh);
  });

  it('simulates only the other employees, labels everything, and keeps manual records untouched', () => {
    const start = handDay();
    const manual = JSON.stringify(start.workReports.find((r) => r.jobId === ID && r.userId === employee));
    const after = simulateCrew(start, ID);
    const reports = after.workReports.filter((r) => r.jobId === ID);
    // The hand-entered day-one report is untouched and not labelled; the day-one report of the other person is added.
    const day = reports.filter((r) => r.date === '2026-12-17');
    expect(day.filter((r) => r.userId === employee)).toHaveLength(1);
    expect(JSON.stringify(day.find((r) => r.userId === employee))).toBe(manual);
    expect(day.find((r) => r.userId === employee)?.simulated).toBeUndefined();
    expect(day.find((r) => r.userId !== employee)?.simulated).toBe(true);
    expect(reports.filter((r) => r.simulated).every((r) => r.status === 'submitted')).toBe(true);
    const entries = after.timeEntries.filter((e) => e.jobId === ID && e.clockIn.startsWith('2026-12-17'));
    expect(entries.filter((e) => e.userId === employee).every((e) => !e.simulated)).toBe(true);
    expect(entries.filter((e) => e.userId !== employee).every((e) => e.simulated)).toBe(true);
    // One report per person and day, never two.
    const keys = reports.map((r) => `${r.userId}|${r.date}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(jobOf(after).checklist.filter((i) => i.simulated).length).toBeGreaterThan(0);
  });

  it('is idempotent and never verifies, closes or invoices', () => {
    const once = simulateCrew(handDay(), ID);
    const twice = simulateCrew(once, ID);
    expect(JSON.stringify(twice)).toBe(JSON.stringify(once));
    expect(once.workReports.some((r) => r.jobId === ID && r.status === 'verified')).toBe(false);
    expect(jobOf(once).stage).toBe('in_progress');
    expect(once.invoices.some((i) => i.jobId === ID)).toBe(false);
    // Simulated reports still wait for the Foreman, who verifies them one at a time.
    const first = once.workReports.find((r) => r.jobId === ID && r.simulated)!;
    const verified = ok(once, foreman, {
      type: 'verifyWorkReport',
      jobId: ID,
      userId: first.userId,
      date: first.date,
      comment: '',
    });
    expect(verified.workReports.filter((r) => r.jobId === ID && r.status === 'verified')).toHaveLength(1);
  });
});
