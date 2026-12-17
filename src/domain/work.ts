import { checklistProgress, openRequired } from './checklist';
import { hoursBetween } from './format';
import { templateOf } from './services';
import type { AppData, Assignment, ChecklistItem, Job, WorkReport } from './types';
import { TRIPS_PER_TRUCK_PER_DAY, workDates, workDaysFor } from './weather';

/** The assignments that count. Reassigned and removed ones are history. */
export const assignmentsOf = (data: AppData, job: Job): Assignment[] =>
  data.assignments
    .filter((item) => item.jobId === job.id && item.status === 'active')
    .sort((a, b) => a.date.localeCompare(b.date));

/** Every assignment the job ever had, including reassigned and removed ones. */
export const historyOf = (data: AppData, job: Job): Assignment[] =>
  data.assignments.filter((item) => item.jobId === job.id).sort((a, b) => a.date.localeCompare(b.date));

/** The work days of a job: its planned days plus any day management added by assigning follow-up work. */
export function jobDates(data: AppData, job: Job): string[] {
  const planned =
    job.schedule && job.estimate && job.schedule.truckCount > 0
      ? workDates(job.schedule.date, workDaysFor(job.estimate.loads, job.schedule.truckCount))
      : job.schedule
        ? [job.schedule.date]
        : [];
  return [...new Set([...planned, ...assignmentsOf(data, job).map((item) => item.date)])].sort();
}

export interface WorkDay {
  date: string;
  planned: number;
  assigned: number;
  reported: number;
  verified: number;
}

/** Per work day: what was planned, what is assigned, and what was reported and verified. Counted work only. */
export function workloadOf(data: AppData, job: Job): { days: WorkDay[]; unassigned: number } {
  if (templateOf(data, job).unit !== 'loads' || !job.schedule || !job.estimate) return { days: [], unassigned: 0 };
  const perDay = job.schedule.truckCount * TRIPS_PER_TRUCK_PER_DAY;
  const original = workDates(job.schedule.date, workDaysFor(job.estimate.loads, job.schedule.truckCount));
  const active = assignmentsOf(data, job);
  const reports = reportsOf(data, job).filter((item) => item.status !== 'returned');
  const days = jobDates(data, job).map((date) => {
    const assigned = active.filter((item) => item.date === date).reduce((sum, item) => sum + item.targetQuantity, 0);
    const index = original.indexOf(date);
    return {
      date,
      planned: index >= 0 ? Math.min(perDay, job.estimate!.loads - index * perDay) : assigned,
      assigned,
      reported: reports.filter((item) => item.date === date).reduce((sum, item) => sum + item.quantity, 0),
      verified: reports
        .filter((item) => item.date === date && item.status === 'verified')
        .reduce((sum, item) => sum + item.quantity, 0),
    };
  });
  const open = active.filter((item) => !currentReport(data, item)).reduce((sum, item) => sum + item.targetQuantity, 0);
  return { days, unassigned: Math.max(0, outstandingOf(data, job).remaining - open) };
}

export const reportsOf = (data: AppData, job: Job): WorkReport[] =>
  data.workReports.filter((item) => item.jobId === job.id);

/** The report that counts for an assignment: any report that has not been returned. */
export const currentReport = (data: AppData, assignment: Assignment): WorkReport | undefined =>
  data.workReports.find((item) => item.assignmentId === assignment.id && item.status !== 'returned');

/** Splits a day's quantity across people. The first people take any remainder. */
export function splitQuantity(total: number, people: number): number[] {
  if (people <= 0) return [];
  const base = Math.floor(total / people);
  const extra = total % people;
  return Array.from({ length: people }, (_, index) => base + (index < extra ? 1 : 0));
}

/** The most one set of trucks can haul in a day. A safety and physical limit, not a production target. */
export const dailyLoadLimit = (job: Job): number => (job.schedule?.truckCount ?? 0) * TRIPS_PER_TRUCK_PER_DAY;

export const verifiedQuantity = (data: AppData, job: Job): number =>
  reportsOf(data, job)
    .filter((item) => item.status === 'verified')
    .reduce((sum, item) => sum + item.quantity, 0);

export const awaitingVerification = (data: AppData, job: Job): WorkReport[] =>
  reportsOf(data, job).filter((item) => item.status === 'submitted');

export interface Outstanding {
  unit: 'loads' | 'tasks';
  target: number;
  verified: number;
  /** Loads still to do. Always zero for task work. */
  remaining: number;
  openItems: ChecklistItem[];
}

/** What is left to schedule. Derived from verified reports, never typed in. */
export function outstandingOf(data: AppData, job: Job): Outstanding {
  const unit = templateOf(data, job).unit;
  const target = unit === 'loads' ? (job.estimate?.loads ?? 0) : 0;
  const verified = verifiedQuantity(data, job);
  return {
    unit,
    target,
    verified,
    remaining: unit === 'loads' ? Math.max(0, target - verified) : 0,
    openItems: openRequired(job),
  };
}

/** Job progress: verified quantity over the target for counted work, else the checklist. One decimal. */
export function jobProgress(data: AppData, job: Job): number {
  const { unit, target, verified } = outstandingOf(data, job);
  if (unit === 'loads' && target > 0) return Math.min(100, Math.round((verified / target) * 1000) / 10);
  return checklistProgress(job);
}

/** Everything is done and verified, so the job can be closed in the normal way. */
export function readyToClose(data: AppData, job: Job): boolean {
  const left = outstandingOf(data, job);
  return (
    left.remaining === 0 &&
    left.openItems.length === 0 &&
    awaitingVerification(data, job).length === 0 &&
    reportsOf(data, job).some((item) => item.status === 'verified')
  );
}

/** Hours a person recorded on a job on one day. */
export function hoursOnDay(data: AppData, jobId: string, userId: string, date: string): number {
  const total = data.timeEntries
    .filter((e) => e.jobId === jobId && e.userId === userId && e.clockOut && e.clockIn.slice(0, 10) === date)
    .reduce((sum, e) => sum + hoursBetween(e.clockIn, e.clockOut!), 0);
  return Math.round(total * 100) / 100;
}

export type RosterState = 'not started' | 'clocked in' | 'reported' | 'verified' | 'returned' | 'missing report';

export interface RosterRow {
  assignment: Assignment;
  state: RosterState;
  report?: WorkReport;
  hours: number;
  flags: string[];
  simulated: boolean;
}

/** Everyone assigned, day by day, with where their work stands. Missing means the day passed with no report. */
export function rosterOf(data: AppData, job: Job): RosterRow[] {
  const today = data.now.slice(0, 10);
  return assignmentsOf(data, job).map((assignment) => {
    const report = currentReport(data, assignment);
    const returned = data.workReports.some((r) => r.assignmentId === assignment.id && r.status === 'returned');
    const entries = data.timeEntries.filter(
      (e) => e.jobId === job.id && e.userId === assignment.userId && e.clockIn.slice(0, 10) === assignment.date,
    );
    const state: RosterState = report
      ? report.status === 'verified'
        ? 'verified'
        : 'reported'
      : returned
        ? 'returned'
        : entries.some((e) => !e.clockOut)
          ? 'clocked in'
          : assignment.date < today
            ? 'missing report'
            : 'not started';
    return {
      assignment,
      state,
      report,
      hours: hoursOnDay(data, job.id, assignment.userId, assignment.date),
      flags: report ? reportFlags(data, report) : [],
      simulated: Boolean(report?.simulated) || entries.some((e) => e.simulated),
    };
  });
}

/** What the Foreman should look at on a report. Flags never block anything. */
export function reportFlags(data: AppData, report: WorkReport): string[] {
  const assignment = data.assignments.find((item) => item.id === report.assignmentId);
  const flags: string[] = [];
  if (assignment && assignment.unit === 'loads' && report.quantity < assignment.targetQuantity) {
    flags.push(`${report.quantity} of ${assignment.targetQuantity} assigned loads`);
  }
  if (report.hours === 0) flags.push('no time recorded');
  if (report.incompleteTasks?.length) flags.push(`${report.incompleteTasks.length} tasks not done`);
  if (report.simulated) flags.push('simulated');
  if (report.evidenceMissing) flags.push('no photo');
  if (report.issue) flags.push('issue reported');
  return flags;
}
