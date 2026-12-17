import type { AppData, Difficulty, Inspection, Stage } from '../domain/types';
import { advanceClock, apply } from '../domain/workflow/apply';

import {
  COMPANIES,
  COMPANY_ID,
  CUSTOMERS,
  EQUIPMENT,
  MATERIALS,
  PERSONA,
  SERVICE_IDS,
  SERVICES,
  SUPPLIERS,
  TEMPLATES,
  TRUCKS,
  USERS,
} from './catalog';
import { jobFrom, SCENARIO_JOB_ID, scenarioJob } from './requests';
import {
  checklistSteps,
  defaultTruckIds,
  type Plan,
  shiftSteps,
  sitePhoto,
  type Step,
  stepsThrough,
  trucks,
} from './scripts';

/** The demonstration's "today": Tuesday, 15 December 2026, 9:15 in Frisco, Texas. */
export const DEMO_NOW = '2026-12-15T15:15:00.000Z';

const inspection = (
  lengthFt: number,
  widthFt: number,
  depthFt: number,
  difficulty: Difficulty,
  equipmentIds: string[],
  conditions: string,
): Inspection => ({ lengthFt, widthFt, depthFt, difficulty, conditions, equipmentIds, notes: '' });

export const SCENARIO_PLAN: Plan = {
  inspection: inspection(
    120,
    60,
    3,
    'standard',
    ['exc-320', 'skid-259'],
    'Firm clay, dry, clear access from the north.',
  ),
  date: '2026-12-17',
  truckIds: trucks(1, 2, 3, 4, 5, 6),
  employeeIds: [PERSONA.employee, 'user-hale'],
  equipmentIds: ['exc-320', 'skid-259'],
};

export function run(data: AppData, steps: Step[]): AppData {
  return steps.reduce((current, step) => {
    const moved = step.at && step.at > current.now ? { ...current, now: step.at } : current;
    const ready = step.waitMinutes ? advanceClock(moved, step.waitMinutes) : moved;
    const result = apply(ready, step.actorId, step.command);
    if (!result.ok) throw new Error(`Demo script step ${step.command.type} failed: ${result.reason}`);
    return result.data;
  }, data);
}

interface Sample {
  id: string;
  number: string;
  title: string;
  customerId: string;
  project: string;
  address: string;
  start: string;
  target: Stage;
  plan: Plan;
}

const sample = (
  number: number,
  title: string,
  customerId: string,
  address: string,
  start: string,
  target: Stage,
  site: Inspection,
  date: string,
  employeeIds: string[],
  truckNumbers: number[],
): Sample => ({
  id: `job-${number}`,
  number: `REQ-${number}`,
  title,
  customerId,
  project: title.split(' ').slice(0, 2).join(' '),
  address,
  start,
  target,
  plan: { inspection: site, date, employeeIds, truckIds: trucks(...truckNumbers), equipmentIds: site.equipmentIds },
});

/** Sample jobs at different stages, ordered by start time so the history reads correctly. */
const SAMPLES: Sample[] = [
  sample(
    2036,
    'Maple Ridge access drive',
    'mapleridge',
    '305 Maple Ridge Way, Frisco, TX',
    '2026-12-07T14:00:00.000Z',
    'released',
    inspection(92, 18, 1, 'standard', ['skid-259'], 'Level lot, good access.'),
    '2026-12-08',
    [PERSONA.employee],
    [1],
  ),
  sample(
    2037,
    'Harborview basement cut',
    'harborview',
    '418 Oakwood Trace, Frisco, TX',
    '2026-12-09T14:00:00.000Z',
    'invoiced',
    inspection(48, 32, 4, 'moderate', ['exc-e35'], 'Sandy clay, narrow side yard.'),
    '2026-12-10',
    [PERSONA.employee, 'user-reyes'],
    [2, 3],
  ),
  sample(
    2038,
    'Sunbelt slab subbase',
    'sunbelt',
    '77 Cedar Creek Rd, Celina, TX',
    '2026-12-11T14:00:00.000Z',
    'dispatched',
    inspection(48, 36, 1, 'standard', ['exc-e35'], 'Compacted fill, dry.'),
    '2026-12-15',
    ['user-hale', 'user-okafor'],
    [7],
  ),
  sample(
    2039,
    'Brampton drainage swale',
    'brampton',
    '1220 Brampton Ln, Prosper, TX',
    '2026-12-14T16:00:00.000Z',
    'approved',
    inspection(85, 14, 2, 'standard', ['exc-e35'], 'Soft shoulder along the swale.'),
    '2026-12-16',
    ['user-reyes'],
    [8],
  ),
  sample(
    2040,
    'Holloway pad grading',
    'holloway',
    '902 Industrial Pkwy, McKinney, TX',
    '2026-12-15T13:00:00.000Z',
    'estimated',
    inspection(110, 75, 1, 'moderate', ['dozer-d5', 'roller-cs'], 'Utility easement on the west side.'),
    '2026-12-18',
    ['user-okafor'],
    [1, 2],
  ),
];

const INSTRUCTIONS: Record<string, string> = {
  'REQ-2036': 'Keep the neighbor’s driveway clear.',
  'REQ-2037': 'Protect the existing foundation wall.',
  'REQ-2038': 'Call before arriving on site.',
  'REQ-2039': 'Stay off the landscaped median.',
  'REQ-2040': 'Avoid the utility easement on the west side.',
};

/** One invented project with two work packages, a few document records and an open blocker. */
function withSampleProject(data: AppData): AppData {
  const projectId = 'proj-holloway-2';
  const packages = ['job-2040', 'job-2042'];
  const result = { ...data };
  result.jobs = data.jobs.map((job) => (packages.includes(job.id) ? { ...job, projectId } : job));
  result.projects = [
    {
      id: projectId,
      companyId: COMPANY_ID,
      serviceId: SERVICE_IDS.excavation,
      name: 'Holloway Phase 2 (sample)',
      status: 'active',
    },
  ];
  const added = { addedById: PERSONA.estimator, addedAt: DEMO_NOW, analyzed: false as const };
  result.documents = [
    {
      id: 'doc-1',
      projectId,
      name: 'Grading plan, sheet C-2 (sample)',
      kind: 'plan',
      source: 'Customer email',
      ...added,
    },
    {
      id: 'doc-2',
      projectId,
      jobId: 'job-2042',
      name: 'Pond outfall detail (sample)',
      kind: 'plan',
      source: 'Civil engineer',
      ...added,
    },
  ];
  result.blockers = [
    {
      id: 'blk-1',
      projectId,
      workPackageIds: ['job-2042'],
      severity: 'critical',
      status: 'open',
      summary: 'Outfall elevation not confirmed by the civil engineer',
      raisedById: PERSONA.foreman,
      raisedAt: DEMO_NOW,
    },
  ];
  return result;
}

export function createSeed(): AppData {
  let data: AppData = {
    now: SAMPLES[0].start,
    activeCompanyId: COMPANY_ID,
    companies: COMPANIES,
    services: SERVICES,
    templates: TEMPLATES,
    projects: [],
    documents: [],
    blockers: [],
    seq: 100,
    weatherRisk: false,
    users: USERS,
    customers: CUSTOMERS,
    trucks: TRUCKS,
    equipment: EQUIPMENT,
    suppliers: SUPPLIERS,
    materials: MATERIALS,
    jobs: [],
    timeEntries: [],
    invoices: [],
    audit: [],
  };

  for (const item of SAMPLES) {
    data = { ...data, now: item.start };
    data.jobs = [
      ...data.jobs,
      jobFrom({
        ...item,
        size: [item.plan.inspection.lengthFt, item.plan.inspection.widthFt, item.plan.inspection.depthFt],
        requestedBy: 'December 30',
        instructions: INSTRUCTIONS[item.number],
        receivedAt: item.start,
      }),
    ];
    // Sample jobs are scheduled relative to their own start date, not the demo's today.
    data = run(data, stepsThrough(item.id, item.plan, item.target));
    if (item.target === 'released') {
      const invoiceId = data.invoices.find((invoice) => invoice.jobId === item.id)!.id;
      data = run(data, [{ actorId: PERSONA.owner, command: { type: 'releaseInvoice', invoiceId } }]);
    }
  }

  data = { ...data, now: DEMO_NOW };
  data.jobs = [
    ...data.jobs,
    jobFrom({
      id: 'job-2042',
      number: 'REQ-2042',
      title: 'Oakline retention pond',
      customerId: 'holloway',
      project: 'Holloway Phase 2',
      address: '940 Industrial Pkwy, McKinney, TX',
      size: [60, 45, 5],
      requestedBy: 'January 8',
      instructions: 'Coordinate with the civil engineer before cutting the outfall.',
      receivedAt: '2026-12-15T14:40:00.000Z',
    }),
  ];
  return withSampleProject(data);
}

export const hasScenarioJob = (data: AppData): boolean => data.jobs.some((job) => job.id === SCENARIO_JOB_ID);

export function deliverScenario(data: AppData): AppData {
  return hasScenarioJob(data) ? data : { ...data, jobs: [...data.jobs, scenarioJob(data.now)] };
}

export const JUMP_TARGETS: Stage[] = [
  'received',
  'analyzed',
  'estimated',
  'pricing',
  'owner_review',
  'approved',
  'scheduled',
  'dispatched',
  'in_progress',
  'submitted',
  'completed',
  'invoiced',
  'released',
];

/** Builds a demo state at any stage by replaying real commands from a fresh seed. */
export function buildStage(target: Stage): AppData {
  let data = deliverScenario(createSeed());
  if (target === 'received') return data;
  data = run(data, stepsThrough(SCENARIO_JOB_ID, SCENARIO_PLAN, target));
  if (target === 'released') {
    const invoiceId = data.invoices.find((invoice) => invoice.jobId === SCENARIO_JOB_ID)!.id;
    data = run(data, [{ actorId: PERSONA.owner, command: { type: 'releaseInvoice', invoiceId } }]);
  }
  return data;
}

export { defaultTruckIds };

/** Demo only: completes the remaining shifts of a job in progress, using the same commands a crew would. */
export function finishShifts(data: AppData, jobId: string): AppData {
  const job = data.jobs.find((item) => item.id === jobId);
  if (job?.stage !== 'in_progress' || !job.dispatch || !job.schedule || !job.estimate) return data;
  const entries = data.timeEntries.filter((entry) => entry.jobId === jobId);
  const open = entries.find((entry) => !entry.clockOut);
  const lead = open?.userId ?? job.dispatch.employeeIds[0];
  const employeeIds = [lead, ...job.dispatch.employeeIds.filter((id) => id !== lead)];
  const { date, truckCount } = job.schedule;
  const loads = job.estimate.loads;
  // A day counts as worked once its loads are in and nobody is still on the clock.
  const worked = open
    ? Object.keys(job.loadLog ?? {}).filter((d) => d < open.clockIn.slice(0, 10)).length
    : Object.keys(job.loadLog ?? {}).length;
  const steps = shiftSteps(
    { jobId, employeeIds, date, truckCount, loads, laborHours: job.estimate.laborHours },
    worked,
    Boolean(open),
  );
  const photographed = job.evidence.some((item) => USERS.find((u) => u.id === item.byId)?.role === 'employee');
  return run(data, [
    ...steps,
    ...(photographed ? [] : [{ actorId: lead, command: sitePhoto(jobId) }]),
    ...checklistSteps(
      jobId,
      lead,
      job.checklist.filter((item) => !item.done).map((item) => item.id),
    ),
    { actorId: lead, command: { type: 'submitWork', jobId, note: 'Ready for review.' } },
  ]);
}
