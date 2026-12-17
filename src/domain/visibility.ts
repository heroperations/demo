import { can } from './permissions';
import type { AppData, Job, Role } from './types';

/**
 * The data a role is allowed to read. Roles without the finance capability get no prices, estimate lines,
 * invoices or audit entries that state an amount. The operational numbers (loads, hours, quantities) stay.
 *
 * In this browser-only prototype the full data still sits in the browser, so this is a presentation rule.
 * The production system must enforce it on the server before anything reaches the person.
 */
export function viewFor(data: AppData, role: Role): AppData {
  const seesMoney = (companyId: string) => can(data, role, 'data.finance', companyId);
  if (data.companies.every((company) => seesMoney(company.id))) return data;

  const redact = (job: Job): Job =>
    seesMoney(job.companyId)
      ? job
      : {
          ...job,
          estimate: job.estimate && { ...job.estimate, lines: [], totalCents: 0 },
          revisions: job.revisions.map((revision) => ({ ...revision, totalCents: 0 })),
          extras: job.extras?.map((extra) => ({ ...extra, amountCents: 0 })),
          servicePrice: job.servicePrice && { ...job.servicePrice, cents: 0 },
        };

  const companyOfJob = (jobId?: string) => data.jobs.find((job) => job.id === jobId)?.companyId ?? data.activeCompanyId;
  return {
    ...data,
    equipment: seesMoney(data.activeCompanyId)
      ? data.equipment
      : data.equipment.map((item) => ({ ...item, hourlyRateCents: 0 })),
    materials: seesMoney(data.activeCompanyId)
      ? data.materials
      : data.materials.map((item) => ({ ...item, priceCents: 0 })),
    services: data.services.map((item) => (item.priceCents === undefined ? item : { ...item, priceCents: 0 })),
    bids: data.bids.map((bid) => (seesMoney(companyOfJob(bid.jobId)) ? bid : { ...bid, priceCents: 0 })),
    jobs: data.jobs.map(redact),
    invoices: data.invoices.filter((invoice) => seesMoney(companyOfJob(invoice.jobId))),
    audit: data.audit.filter((event) => !event.restricted || seesMoney(companyOfJob(event.jobId))),
  };
}
