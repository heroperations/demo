import type { ChecklistItem, Evidence, Job } from './types';

/** Share of checklist items done, 0 to 100. A job with no checklist yet has made no progress. */
export function checklistProgress(job: Job): number {
  if (job.checklist.length === 0) return 0;
  return Math.round((job.checklist.filter((item) => item.done).length / job.checklist.length) * 100);
}

/** Required items still open. Work cannot be handed over while any remain. */
export const openRequired = (job: Job): ChecklistItem[] => job.checklist.filter((item) => item.required && !item.done);

/** Field photos, taken once the job was dispatched, that no checklist item uses yet. Newest first. */
export const unlinkedEvidence = (job: Job): Evidence[] =>
  job.evidence
    .filter((photo) => job.dispatch && photo.at >= job.dispatch.at)
    .filter((photo) => !job.checklist.some((item) => item.evidenceId === photo.id))
    .reverse();
