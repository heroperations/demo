import { actualHours } from './reports';
import type { AppData, Job } from './types';

/** Demonstration assumption: below this share of the estimated hours, the record looks incomplete. */
export const MIN_HOURS_SHARE = 0.75;

/** Where the field record falls short of the approved work. Empty means nothing to resolve. */
export function shortfalls(data: AppData, job: Job): string[] {
  const estimate = job.estimate;
  if (!estimate) return [];
  const list: string[] = [];
  const loads = job.actualLoads ?? 0;
  const hours = actualHours(data, job.id);
  const onSite = job.evidence.some((item) => data.users.find((u) => u.id === item.byId)?.role === 'employee');
  if (loads < estimate.loads) list.push(`${loads} of ${estimate.loads} truck loads recorded`);
  if (hours < estimate.laborHours * MIN_HOURS_SHARE) {
    list.push(`${hours} of ${estimate.laborHours} estimated hours recorded`);
  }
  if (!onSite) list.push('no site photo from the crew');
  return list;
}
