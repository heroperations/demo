import { stageIndex } from '../../domain/stages';
import type { Job, Role } from '../../domain/types';

export type SectionKey = 'request' | 'estimate' | 'schedule' | 'field' | 'invoice' | 'history' | 'result' | 'project';

/** Which records each role can open from a job. Rows that would be empty are left out. */
export function sectionsFor(job: Job, role: Role, hasInvoice: boolean): { key: SectionKey; label: string }[] {
  const planner = role === 'owner' || role === 'foreman';
  const office = role !== 'employee';
  const all: { key: SectionKey; label: string; show: boolean }[] = [
    { key: 'request', label: 'Customer request', show: office },
    {
      key: 'estimate',
      label: planner ? 'Scope and estimate' : 'Estimate',
      show: office && Boolean(planner ? job.analysis : job.estimate),
    },
    {
      key: 'schedule',
      label: 'Schedule and crew',
      show: (planner && stageIndex(job.stage) >= stageIndex('scheduled')) || Boolean(job.dispatch),
    },
    { key: 'field', label: 'Field record', show: Boolean(job.dispatch) },
    { key: 'invoice', label: 'Invoice', show: hasInvoice && (role === 'owner' || role === 'accounting') },
    { key: 'project', label: 'Project and blockers', show: office && Boolean(job.projectId) },
    { key: 'history', label: 'History', show: office },
    { key: 'result', label: 'Business value', show: role === 'owner' && Boolean(job.estimate) },
  ];
  return all.filter((item) => item.show);
}
