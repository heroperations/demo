import { nextStep, STAGE_INFO } from '../stages';
import type { AppData, Blocker, Job, Stage, User } from '../types';

/** A readable explanation of why an action is blocked. */
export class Blocked extends Error {}

export function ensure(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Blocked(reason);
}

/** Open critical blockers that stop this work package from being approved. */
export const criticalBlockers = (data: AppData, job: Job): Blocker[] =>
  data.blockers.filter(
    (item) => item.status === 'open' && item.severity === 'critical' && item.workPackageIds.includes(job.id),
  );

/** Refuses an approval while a critical blocker is open on the job. */
export function requireNoBlockers(data: AppData, job: Job): void {
  const open = criticalBlockers(data, job);
  ensure(open.length === 0, `Resolve the critical blocker first: ${open.map((item) => item.summary).join('; ')}.`);
}

export function nextId(data: AppData, prefix: string): string {
  data.seq += 1;
  return `${prefix}-${data.seq}`;
}

/** Pass `restricted` when the summary states an amount. Roles that may not see money never read it. */
export function log(data: AppData, actor: User, summary: string, jobId?: string, restricted = false): void {
  data.audit.unshift({
    id: nextId(data, 'aud'),
    at: data.now,
    userId: actor.id,
    jobId,
    summary,
    ...(restricted ? { restricted } : {}),
  });
}

export function findJob(data: AppData, jobId: string): Job {
  const job = data.jobs.find((item) => item.id === jobId);
  ensure(job, 'That job no longer exists.');
  return job;
}

export function requireStage(job: Job, ...stages: Stage[]): void {
  ensure(
    stages.includes(job.stage),
    `${job.number} is at "${STAGE_INFO[job.stage].label}". Next step: ${nextStep(job).toLowerCase()}.`,
  );
}

export function requireAssigned(job: Job, actor: User): void {
  ensure(job.dispatch?.employeeIds.includes(actor.id), `${actor.name} is not assigned to ${job.number}.`);
}

export function requireText(value: string, what: string): string {
  const text = value.trim();
  ensure(text.length >= 3, `Enter ${what} (at least 3 characters).`);
  return text;
}
