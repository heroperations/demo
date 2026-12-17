import { serviceCost } from './reports';
import type { AppData } from './types';

export interface HouseholdRow {
  id: string;
  name: string;
  address: string;
  registered: boolean;
  requests: number;
  complimentaryUsed: boolean;
  paid: number;
  lastService?: string;
}

export interface CampaignStats {
  households: number;
  registered: number;
  requests: number;
  complimentaryUsed: number;
  paidRepeat: number;
  completed: number;
  invoicedCents: number;
  /** Invoices the Owner has released. */
  releasedCents: number;
  /** Cost of complimentary visits, from recorded hours. The homeowner is not charged. */
  costAbsorbedCents: number;
  /** Complimentary visits with no recorded hours yet. */
  costPending: number;
  /** An illustration, not a forecast: registered households times the average sample price. */
  illustrationCents: number;
  rows: HouseholdRow[];
}

/** Counted from the records. The one illustration is labelled as such wherever it is shown. */
export function campaignStats(data: AppData): CampaignStats {
  const jobs = data.jobs.filter((job) => job.householdId);
  const invoices = data.invoices.filter((invoice) => jobs.some((job) => job.id === invoice.jobId));
  const free = jobs.filter((job) => job.servicePrice?.complimentary);
  const costs = free.map((job) => serviceCost(data, job));
  const prices = data.communities
    .flatMap((community) => community.serviceIds)
    .map((id) => data.services.find((service) => service.id === id)?.priceCents ?? 0)
    .filter((cents) => cents > 0);
  const average = prices.length === 0 ? 0 : Math.round(prices.reduce((sum, cents) => sum + cents, 0) / prices.length);
  const registered = data.households.filter((item) => item.registered).length;
  return {
    households: data.households.length,
    registered,
    requests: jobs.length,
    complimentaryUsed: free.length,
    paidRepeat: jobs.filter((job) => job.servicePrice && !job.servicePrice.complimentary).length,
    completed: jobs.filter((job) => ['completed', 'invoiced', 'released'].includes(job.stage)).length,
    invoicedCents: invoices.reduce((sum, invoice) => sum + invoice.totalCents, 0),
    releasedCents: invoices
      .filter((invoice) => invoice.status === 'released')
      .reduce((sum, invoice) => sum + invoice.totalCents, 0),
    costAbsorbedCents: costs.reduce<number>((sum, cents) => sum + (cents ?? 0), 0),
    costPending: costs.filter((cents) => cents === null).length,
    illustrationCents: registered * average,
    rows: data.households.map((household) => {
      const own = jobs.filter((job) => job.householdId === household.id);
      const last = own.at(-1);
      return {
        id: household.id,
        name: household.name,
        address: household.address,
        registered: household.registered,
        requests: own.length,
        complimentaryUsed: Boolean(household.complimentaryJobId),
        paid: own.filter((job) => job.servicePrice && !job.servicePrice.complimentary).length,
        lastService: last && data.services.find((service) => service.id === last.serviceId)?.name,
      };
    }),
  };
}
