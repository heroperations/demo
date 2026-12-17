import { SAMPLE_DOCUMENTS } from '../../domain/prepared';
import type { AppData, Job, ProjectDocument } from '../../domain/types';
import { COMPANY_ID, PERSONA, SERVICE_IDS } from '../catalog';
import { jobFrom } from '../requests';

/** The fictional construction project (Alder Bend). All names, places and figures are invented. */
export const CONSTRUCTION_PROJECT_ID = 'proj-alder-bend';
export const CONSTRUCTION_JOB_ID = 'job-3102';

const REQUEST_BODY = [
  'Hello Ridgecrest team,',
  'We are preparing Phase 4 of Alder Bend Estates at Quarry Hill Road, Fenwick Crossing (Marlow County). Attached are our earthwork bid sheet, two bidder proposals, a bidder workbook, the preliminary plan sheets, the geotechnical summary and a draft scope of work.',
  'The first package we would like you to price and schedule is the pad cut and spoil haul-off for Blocks B and C, about 140 ft by 70 ft and roughly 3 ft deep. Please haul all spoil off site and keep the Quarry Hill Road entrance open for deliveries. We would like it finished by January 22.',
  'Some of the numbers in the attachments do not agree with each other. Please flag anything you cannot reconcile before you commit to a price.',
  'Thank you,\nMorgan Ellis',
].join('\n\n');

const PACKAGES = [
  { n: 1, title: 'Clearing, grubbing and demolition', size: [200, 90, 1] as [number, number, number] },
  { n: 2, title: 'Pad cut and spoil haul-off, Blocks B and C', size: [140, 70, 3] as [number, number, number] },
  { n: 3, title: 'Import and place fill', size: [180, 80, 2] as [number, number, number] },
  { n: 4, title: 'Moisture conditioning, poly and lot grading', size: [160, 75, 2] as [number, number, number] },
];

const PREREQUISITES = ['Permit status confirmed', 'Soil suitability testing reviewed', 'Plan revision confirmed'];

const hasConstruction = (data: AppData): boolean => data.projects.some((item) => item.id === CONSTRUCTION_PROJECT_ID);

/**
 * Simulates the customer's email arriving with its attachments (or without them, to attach by hand).
 * It records documents only. Nothing is analyzed until someone runs the prepared analysis.
 */
export function deliverConstruction(data: AppData, withAttachments: boolean): AppData {
  if (hasConstruction(data)) return data;
  const jobs: Job[] = PACKAGES.map(({ n, title, size }) => ({
    ...jobFrom({
      id: `job-310${n}`,
      number: `REQ-310${n}`,
      title: `Alder Bend Phase 4, WP-${n}: ${title}`,
      customerId: 'alderbend',
      project: 'Alder Bend Estates Phase 4',
      address: 'Quarry Hill Road, Fenwick Crossing',
      size,
      requestedBy: 'January 22',
      instructions: 'Haul all spoil off site. Keep the Quarry Hill Road entrance open.',
      subject:
        n === 2
          ? 'Alder Bend Phase 4: pricing for the Block B and C pad cut and haul-off'
          : `Alder Bend Phase 4, work package ${n}: ${title}`,
      body: n === 2 ? REQUEST_BODY : undefined,
      receivedAt: data.now,
    }),
    projectId: CONSTRUCTION_PROJECT_ID,
    prerequisites: PREREQUISITES.map((label, index) => ({ id: `pre-${index + 1}`, label, done: false })),
  }));
  const documents: ProjectDocument[] = withAttachments
    ? SAMPLE_DOCUMENTS.map((sample, index) => ({
        id: `doc-ab-${index + 1}`,
        projectId: CONSTRUCTION_PROJECT_ID,
        name: sample.name,
        kind: sample.kind,
        source: 'Customer email (simulated)',
        addedById: PERSONA.foreman,
        addedAt: data.now,
        analyzed: false,
        revision: sample.revision,
        fileName: sample.file,
        sampleId: sample.id,
      }))
    : [];
  return {
    ...data,
    customers: data.customers,
    jobs: [...data.jobs, ...jobs],
    projects: [
      ...data.projects,
      {
        id: CONSTRUCTION_PROJECT_ID,
        companyId: COMPANY_ID,
        serviceId: SERVICE_IDS.excavation,
        name: 'Alder Bend Estates Phase 4 (fictional)',
        status: 'planning',
      },
    ],
    documents: [...data.documents, ...documents],
  };
}
