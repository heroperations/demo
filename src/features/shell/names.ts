import type { AppData, Job } from '../../domain/types';

export const customerName = (data: AppData, job: Job): string =>
  data.customers.find((customer) => customer.id === job.customerId)?.name ?? job.customerId;

export const userName = (data: AppData, id: string): string => data.users.find((u) => u.id === id)?.name ?? id;
