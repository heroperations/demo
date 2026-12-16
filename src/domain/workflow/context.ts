import { STAGE_INFO } from '../stages';
import type { AppData, Job, Stage, User } from '../types';

/** A readable explanation of why an action is blocked. */
export class Blocked extends Error {}

export function ensure(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Blocked(reason);
}

export function nextId(data: AppData, prefix: string): string {
  data.seq += 1;
  return `${prefix}-${data.seq}`;
}

export function log(data: AppData, actor: User, summary: string, jobId?: string): void {
  data.audit.unshift({ id: nextId(data, 'aud'), at: data.now, userId: actor.id, jobId, summary });
}

export function findJob(data: AppData, jobId: string): Job {
  const job = data.jobs.find((item) => item.id === jobId);
  ensure(job, 'That job no longer exists.');
  return job;
}

export function requireStage(job: Job, ...stages: Stage[]): void {
  ensure(
    stages.includes(job.stage),
    `${job.number} is at "${STAGE_INFO[job.stage].label}". Next step: ${STAGE_INFO[job.stage].next.toLowerCase()}.`,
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
