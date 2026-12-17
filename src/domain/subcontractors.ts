import type { AppData, Job, SubBid, Subcontractor, User } from './types';

/** Field people the company itself employs. Subcontractor crew and truck drivers are not part of it. */
export const isInternalCrew = (user: User): boolean =>
  user.role === 'employee' && !user.driver && !user.subcontractorId;

/** Who may be assigned to this job's crew: the selected subcontractor's people, or the company's own. */
export function crewFor(data: AppData, job: Pick<Job, 'outsourced'>): User[] {
  const owner = job.outsourced?.subcontractorId;
  return data.users.filter((user) =>
    owner ? user.role === 'employee' && user.subcontractorId === owner : isInternalCrew(user),
  );
}

export const subcontractorOf = (data: AppData, job: Pick<Job, 'outsourced'>): Subcontractor | undefined =>
  data.subcontractors.find((item) => item.id === job.outsourced?.subcontractorId);

export const bidsFor = (data: AppData, jobId: string): SubBid[] => data.bids.filter((bid) => bid.jobId === jobId);

/** Work that can still be offered to a subcontractor: priced and approved, not yet sent out. */
export const canOutsource = (job: Job): boolean =>
  ['approved', 'scheduled'].includes(job.stage) && Boolean(job.estimate);
