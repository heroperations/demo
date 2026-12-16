import { RATES } from './estimate';
import { hoursBetween } from './format';
import { stageIndex } from './stages';
import type { AppData, Job } from './types';

export function actualHours(data: AppData, jobId: string, userId?: string): number {
  const total = data.timeEntries
    .filter((entry) => entry.jobId === jobId && (!userId || entry.userId === userId) && entry.clockOut)
    .reduce((sum, entry) => sum + hoursBetween(entry.clockIn, entry.clockOut!), 0);
  return Math.round(total * 100) / 100;
}

export interface JobCosts {
  estimatedCents: number;
  estimatedHours: number;
  actualHours: number;
  actualCents: number;
  profitCents: number;
}

/**
 * Illustrative actual cost: logged labor hours and recorded loads replace the estimated ones.
 * Other direct costs are carried from the estimate. Margin and contingency are not costs.
 */
export function jobCosts(data: AppData, job: Job): JobCosts | null {
  const estimate = job.estimate;
  if (!estimate) return null;
  const hours = actualHours(data, job.id);
  const loads = job.actualLoads ?? estimate.loads;
  const carried = estimate.lines
    .filter((line) => ['equipment', 'materials', 'mobilization', 'extra'].includes(line.key))
    .reduce((sum, line) => sum + line.amountCents, 0);
  const actualCents = carried + Math.round(hours * RATES.laborCentsPerHour) + loads * RATES.haulCentsPerLoad;
  return {
    estimatedCents: estimate.totalCents,
    estimatedHours: estimate.laborHours,
    actualHours: hours,
    actualCents,
    profitCents: estimate.totalCents - actualCents,
  };
}

/** Jobs where the field work is finished, so actual costs are meaningful. */
export const finishedJobs = (data: AppData): Job[] =>
  data.jobs.filter((job) => stageIndex(job.stage) >= stageIndex('submitted'));

export interface Summary {
  incoming: number;
  pendingApprovals: number;
  active: number;
  scheduled: number;
  crewAvailable: number;
  crewTotal: number;
  releasedCents: number;
  draftCents: number;
  pipelineCents: number;
}

export function summary(data: AppData): Summary {
  const count = (...stages: Job['stage'][]) => data.jobs.filter((job) => stages.includes(job.stage)).length;
  const invoiceSum = (status: 'draft' | 'released') =>
    data.invoices.filter((inv) => inv.status === status).reduce((sum, inv) => sum + inv.totalCents, 0);
  const busy = new Set(
    data.jobs
      .filter((job) => ['dispatched', 'in_progress'].includes(job.stage))
      .flatMap((job) => job.dispatch?.employeeIds ?? []),
  );
  const crew = data.users.filter((user) => user.role === 'employee' && !user.driver);
  return {
    incoming: count('received', 'analyzed'),
    pendingApprovals: count('estimated', 'owner_review'),
    active: count('dispatched', 'in_progress', 'submitted'),
    scheduled: count('scheduled', 'dispatched'),
    crewAvailable: crew.filter((user) => user.available && !busy.has(user.id)).length,
    crewTotal: crew.length,
    releasedCents: invoiceSum('released'),
    draftCents: invoiceSum('draft'),
    pipelineCents: data.jobs
      .filter((job) => job.estimate && !['invoiced', 'released'].includes(job.stage))
      .reduce((sum, job) => sum + job.estimate!.totalCents, 0),
  };
}

export function alerts(data: AppData): { jobId: string; text: string }[] {
  const list: { jobId: string; text: string }[] = [];
  for (const job of data.jobs) {
    if (job.returnNote && job.stage === 'analyzed') {
      list.push({ jobId: job.id, text: `${job.number} was returned for revision.` });
    }
    if (
      data.weatherRisk &&
      job.schedule &&
      !job.schedule.weatherRisk &&
      ['scheduled', 'dispatched'].includes(job.stage)
    ) {
      list.push({ jobId: job.id, text: `${job.number} was planned before the weather risk. Review its trucks.` });
    }
    if (job.stage === 'owner_review') {
      list.push({ jobId: job.id, text: `${job.number} is waiting for Owner approval.` });
    }
  }
  return list;
}
