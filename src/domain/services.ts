import type { AppData, Job, Service, WorkflowTemplate } from './types';

/** Custom-priced work: scope, financial and customer approvals come before scheduling. */
export const CONSTRUCTION_TEMPLATE: WorkflowTemplate = {
  id: 'tpl-construction',
  name: 'Construction job',
  approvalRequired: true,
  locateRequired: true,
  unit: 'loads',
  checklist: [
    { id: 'area', label: 'Work area marked out', required: true, kind: 'task' },
    { id: 'grade', label: 'Excavation and grading complete to plan', required: true, kind: 'task' },
    { id: 'photo', label: 'Finished grade photographed', required: true, kind: 'evidence' },
    { id: 'site', label: 'Site left clean and safe', required: true, kind: 'task' },
  ],
};

/** Routine work at a configured price: no custom estimate and no approval chain. */
export const STANDARD_SERVICE_TEMPLATE: WorkflowTemplate = {
  id: 'tpl-standard-service',
  name: 'Standard service order',
  approvalRequired: false,
  locateRequired: false,
  unit: 'tasks',
  checklist: [
    { id: 'done', label: 'Service completed', required: true, kind: 'task' },
    { id: 'photo', label: 'Photo of the finished work', required: false, kind: 'evidence' },
  ],
};

/** Residential snow clearing: fixed price, before and after photos required. */
export const HOA_SNOW_TEMPLATE: WorkflowTemplate = {
  id: 'tpl-hoa-snow',
  name: 'Residential snow clearing',
  approvalRequired: false,
  locateRequired: false,
  unit: 'tasks',
  checklist: [
    { id: 'before', label: 'Before photo of the driveway', required: true, kind: 'evidence', category: 'Before' },
    { id: 'drive', label: 'Driveway cleared', required: true, kind: 'task' },
    { id: 'access', label: 'Walkway and access areas cleared', required: true, kind: 'task' },
    { id: 'inspect', label: 'Inspected for missed spots', required: true, kind: 'task' },
    { id: 'after', label: 'After photo of the driveway', required: true, kind: 'evidence', category: 'Finished' },
  ],
};

/** Residential landscaping visit: fixed price, before and after photos required. */
export const HOA_LANDSCAPE_TEMPLATE: WorkflowTemplate = {
  id: 'tpl-hoa-landscape',
  name: 'Residential landscaping visit',
  approvalRequired: false,
  locateRequired: false,
  unit: 'tasks',
  checklist: [
    { id: 'before', label: 'Before photo of the yard', required: true, kind: 'evidence', category: 'Before' },
    { id: 'beds', label: 'Beds weeded and edged', required: true, kind: 'task' },
    { id: 'trim', label: 'Shrubs and hedges trimmed', required: true, kind: 'task' },
    { id: 'debris', label: 'Clippings removed from the property', required: true, kind: 'task' },
    { id: 'after', label: 'After photo of the yard', required: true, kind: 'evidence', category: 'Finished' },
  ],
};

/** Residential yard maintenance: fixed price, before and after photos required. */
export const HOA_YARD_TEMPLATE: WorkflowTemplate = {
  id: 'tpl-hoa-yard',
  name: 'Residential yard maintenance',
  approvalRequired: false,
  locateRequired: false,
  unit: 'tasks',
  checklist: [
    { id: 'before', label: 'Before photo of the lawn', required: true, kind: 'evidence', category: 'Before' },
    { id: 'mow', label: 'Lawn mowed and trimmed', required: true, kind: 'task' },
    { id: 'blow', label: 'Paths and driveway edges blown clean', required: true, kind: 'task' },
    { id: 'after', label: 'After photo of the lawn', required: true, kind: 'evidence', category: 'Finished' },
  ],
};

export const serviceOf = (data: AppData, job: Job): Service | undefined =>
  data.services.find((service) => service.id === job.serviceId);

/** The rules that apply to a job. A job whose service is unknown follows the strictest template. */
export function templateOf(data: AppData, job: Job): WorkflowTemplate {
  const templateId = serviceOf(data, job)?.templateId;
  return data.templates.find((template) => template.id === templateId) ?? CONSTRUCTION_TEMPLATE;
}
