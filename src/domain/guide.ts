import { day, plural } from './format';
import { nextStep, STAGE_INFO } from './stages';
import type { AppData, Job, Role } from './types';
import { assignmentsOf, awaitingVerification, currentReport, jobProgress, outstandingOf } from './work';

export interface GuideStep {
  text: string;
  /** Who has the next step. Null when nothing is left to do. */
  role: Role | null;
  /** One sentence on why this is next, so the presenter never returns to a screen without a reason. */
  why?: string;
}

/**
 * The next step of the guided demonstration. Before the job is on site it is the stage's step. On site it
 * follows verified progress: meeting one person's quota does not mean the job is done, so the next step
 * depends on what the Foreman has verified against the whole job.
 */
export function guideFor(data: AppData, job: Job): GuideStep {
  const base: GuideStep = { text: nextStep(job), role: STAGE_INFO[job.stage].role };
  if (job.stage !== 'in_progress') return base;

  const active = assignmentsOf(data, job);
  const today = data.now.slice(0, 10);
  const open = active.filter((item) => !currentReport(data, item));
  // Assignments for days that have not arrived yet are not waiting on anyone today.
  const unreported = open.filter((item) => item.date <= today);
  const later = open.filter((item) => item.date > today);
  const waiting = awaitingVerification(data, job);
  const left = outstandingOf(data, job);

  if (waiting.length > 0) {
    return unreported.length > 0 && data.guidedDemo
      ? {
          text: `Verify ${plural(waiting.length, 'report')}`,
          role: 'foreman',
          why: 'Continuing as Foreman fills in the rest of the simulated crew. Nothing is verified for you.',
        }
      : {
          text: `Verify ${plural(waiting.length, 'report')}`,
          role: 'foreman',
          ...(unreported.length > 0 ? { why: `${plural(unreported.length, 'assignment')} still to report.` } : {}),
        };
  }
  if (unreported.length > 0) {
    return {
      text: `Report today's work (${unreported.length} of ${active.length} assignments open)`,
      role: 'employee',
    };
  }
  if (left.remaining > 0 && later.length > 0) {
    return {
      text: `Next work day is ${day(later[0].date)}`,
      role: 'employee',
      why: `${left.verified} of ${left.target} loads verified. The rest is already assigned; move the demo clock to that day.`,
    };
  }
  if (left.remaining > 0) {
    return {
      text: `Schedule the remaining ${plural(left.remaining, 'load')}`,
      role: 'owner',
      why: `${left.verified} of ${left.target} loads verified (${jobProgress(data, job)}%). Assign someone for the next working day.`,
    };
  }
  if (left.openItems.length > 0) {
    const inspection = left.openItems.every((item) => item.kind === 'inspection');
    return {
      text: inspection ? 'Complete the final inspection' : 'Finish the open checklist items',
      role: inspection ? 'foreman' : 'employee',
      why: 'All quantities are verified.',
    };
  }
  return { text: 'Close the job', role: 'owner', why: 'All work is verified and the final inspection is done.' };
}
