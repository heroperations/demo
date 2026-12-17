import { money } from '../format';
import { bidsFor, canOutsource } from '../subcontractors';
import type { AppData, Command, SubBid, User } from '../types';
import { TRIPS_PER_TRUCK_PER_DAY } from '../weather';

import { ensure, findJob, log, nextId, requireNoBlockers } from './context';

type Of<T extends Command['type']> = Extract<Command, { type: T }>;

/** How each fictional company prices and staffs a job, as a share of the internal estimate. Invented. */
const OFFERS = [
  { share: 0.86, extraDays: 1, note: 'Lower price, one extra day. Simulated bid from a fictional company.' },
  { share: 0.97, extraDays: 0, note: 'Faster start, own trucks and spotter. Simulated bid from a fictional company.' },
];

/** Creates the simulated offers for a job. Deterministic: the same job always gets the same bids. */
export function requestBids(data: AppData, actor: User, command: Of<'requestBids'>): void {
  const job = findJob(data, command.jobId);
  ensure(canOutsource(job), `${job.number} must be priced and approved, and not yet dispatched, to ask for bids.`);
  ensure(!job.outsourced, `${job.number} is already given to a subcontractor.`);
  ensure(bidsFor(data, job.id).length === 0, `Bids for ${job.number} were already requested.`);
  ensure(data.subcontractors.length > 0, 'No subcontractor companies are set up.');
  const estimate = job.estimate!;
  const trucks = Math.max(1, job.schedule?.truckCount ?? 2);
  const baseDays = Math.max(1, Math.ceil(estimate.loads / (trucks * TRIPS_PER_TRUCK_PER_DAY)));
  data.subcontractors.forEach((company, index) => {
    const offer = OFFERS[index % OFFERS.length];
    const bid: SubBid = {
      id: nextId(data, 'bid'),
      jobId: job.id,
      subcontractorId: company.id,
      priceCents: Math.round((estimate.totalCents * offer.share) / 100) * 100,
      days: baseDays + offer.extraDays,
      trucks,
      note: offer.note,
      status: 'open',
      simulated: true,
      at: data.now,
    };
    data.bids.push(bid);
  });
  log(data, actor, `Requested subcontractor bids for ${job.number} (simulated)`, job.id);
}

/** Gives the work to one bidder. Dispatch, reporting and Foreman verification then run as for any crew. */
export function selectBid(data: AppData, actor: User, command: Of<'selectBid'>): void {
  const job = findJob(data, command.jobId);
  requireNoBlockers(data, job);
  ensure(canOutsource(job), `${job.number} can no longer be given to a subcontractor.`);
  ensure(!job.outsourced, `${job.number} is already given to a subcontractor.`);
  const bid = data.bids.find((item) => item.id === command.bidId && item.jobId === job.id);
  ensure(bid && bid.status === 'open', 'Choose one of the open bids for this job.');
  const company = data.subcontractors.find((item) => item.id === bid.subcontractorId);
  ensure(company, 'That subcontractor no longer exists.');
  for (const other of bidsFor(data, job.id)) other.status = other.id === bid.id ? 'selected' : 'declined';
  job.outsourced = { subcontractorId: company.id, bidId: bid.id, selectedById: actor.id, selectedAt: data.now };
  // A crew already released to someone else for this job is cleared so the subcontractor's people are assigned.
  if (job.dispatch) {
    job.dispatch = undefined;
    data.assignments = data.assignments.filter((item) => item.jobId !== job.id);
    job.stage = 'approved';
  }
  log(data, actor, `Gave ${job.number} to ${company.name} for ${money(bid.priceCents)}`, job.id, true);
}
