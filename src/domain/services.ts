import type { AppData, Job, Service, WorkflowTemplate } from './types';

/** Custom-priced work: scope, financial and customer approvals come before scheduling. */
export const CONSTRUCTION_TEMPLATE: WorkflowTemplate = {
  id: 'tpl-construction',
  name: 'Construction job',
  approvalRequired: true,
  locateRequired: true,
};

/** Routine work at a configured price: no custom estimate and no approval chain. */
export const STANDARD_SERVICE_TEMPLATE: WorkflowTemplate = {
  id: 'tpl-standard-service',
  name: 'Standard service order',
  approvalRequired: false,
  locateRequired: false,
};

export const serviceOf = (data: AppData, job: Job): Service | undefined =>
  data.services.find((service) => service.id === job.serviceId);

/** The rules that apply to a job. A job whose service is unknown follows the strictest template. */
export function templateOf(data: AppData, job: Job): WorkflowTemplate {
  const templateId = serviceOf(data, job)?.templateId;
  return data.templates.find((template) => template.id === templateId) ?? CONSTRUCTION_TEMPLATE;
}
