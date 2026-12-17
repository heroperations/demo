import { checklistProgress, openRequired } from './checklist';
import { hoursBetween } from './format';
import { templateOf } from './services';
import type { AppData, Assignment, ChecklistItem, Job, WorkReport } from './types';
import { TRIPS_PER_TRUCK_PER_DAY } from './weather';

export const assignmentsOf = (data: AppData, job: Job): Assignment[] =>
  data.assignments.filter((item) => item.jobId === job.id).sort((a, b) => a.date.localeCompare(b.date));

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

/** What the Foreman should look at on a report. Flags never block anything. */
export function reportFlags(data: AppData, report: WorkReport): string[] {
  const assignment = data.assignments.find((item) => item.id === report.assignmentId);
  const flags: string[] = [];
  if (assignment && assignment.unit === 'loads' && report.quantity < assignment.targetQuantity) {
    flags.push(`${report.quantity} of ${assignment.targetQuantity} assigned loads`);
  }
  if (report.hours === 0) flags.push('no time recorded');
  if (report.evidenceMissing) flags.push('no photo');
  if (report.issue) flags.push('issue reported');
  return flags;
}
