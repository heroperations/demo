import type { AppData } from './types';

export interface CampaignStats {
  households: number;
  registered: number;
  requests: number;
  complimentaryUsed: number;
  paidRepeat: number;
  completed: number;
  invoicedCents: number;
}

/** Counted from the records only. Nothing is projected or assumed. */
export function campaignStats(data: AppData): CampaignStats {
  const jobs = data.jobs.filter((job) => job.householdId);
  const invoices = data.invoices.filter((invoice) => jobs.some((job) => job.id === invoice.jobId));
  return {
    households: data.households.length,
    registered: data.households.filter((item) => item.registered).length,
    requests: jobs.length,
    complimentaryUsed: jobs.filter((job) => job.servicePrice?.complimentary).length,
    paidRepeat: jobs.filter((job) => job.servicePrice && !job.servicePrice.complimentary).length,
    completed: jobs.filter((job) => ['completed', 'invoiced', 'released'].includes(job.stage)).length,
    invoicedCents: invoices.reduce((sum, invoice) => sum + invoice.totalCents, 0),
  };
}
