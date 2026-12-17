import { actualHours } from './reports';
import type { AppData, Job } from './types';
import { outstandingOf } from './work';

/** Demonstration assumption: below this share of the estimated hours, the record looks incomplete. */
export const MIN_HOURS_SHARE = 0.75;

/** What is still outstanding or off against the approved work. Empty means nothing to explain at closure. */
export function shortfalls(data: AppData, job: Job): string[] {
  const estimate = job.estimate;
  if (!estimate) return [];
  const list: string[] = [];
  const left = outstandingOf(data, job);
  const hours = actualHours(data, job.id);
  if (left.unit === 'loads' && left.remaining > 0) {
    list.push(`${left.verified} of ${left.target} truck loads verified`);
  }
  if (left.openItems.length > 0) list.push(`${left.openItems.length} required checklist items open`);
  if (hours < estimate.laborHours * MIN_HOURS_SHARE) {
    list.push(`${hours} of ${estimate.laborHours} estimated hours recorded`);
  }
  return list;
}
