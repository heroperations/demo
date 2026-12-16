import type { IncomingRequest, Job } from '../domain/types';

import { CUSTOMERS } from './catalog';

interface JobSeed {
  id: string;
  number: string;
  title: string;
  customerId: string;
  project: string;
  address: string;
  size: [number, number, number];
  requestedBy: string;
  instructions: string;
  missing: string[];
  receivedAt: string;
}

export function jobFrom(seed: JobSeed): Job {
  const customer = CUSTOMERS.find((item) => item.id === seed.customerId)!;
  const [lengthFt, widthFt, depthFt] = seed.size;
  const request: IncomingRequest = {
    from: `${customer.contact} <${customer.email}>`,
    subject: `Excavation request: ${seed.title}`,
    body: [
      `Hello Ridgecrest team,`,
      `We need excavation for ${seed.title} at ${seed.address}. The area is roughly ${lengthFt} ft by ${widthFt} ft and about ${depthFt} ft deep.`,
      `We would like it finished by ${seed.requestedBy}. ${seed.instructions}`,
      `Thank you,\n${customer.contact}`,
    ].join('\n\n'),
    receivedAt: seed.receivedAt,
    lengthFt,
    widthFt,
    depthFt,
    requestedBy: seed.requestedBy,
    instructions: seed.instructions,
    missing: seed.missing,
  };
  return {
    id: seed.id,
    number: seed.number,
    title: seed.title,
    customerId: seed.customerId,
    project: seed.project,
    address: seed.address,
    stage: 'received',
    request,
    scope: [],
    revision: 0,
    revisions: [],
    progress: 0,
    progressNotes: [],
    evidence: [],
  };
}

/** The one job the guided demonstration follows from email to released invoice. */
export const SCENARIO_JOB_ID = 'job-2041';

export const scenarioJob = (receivedAt: string): Job =>
  jobFrom({
    id: SCENARIO_JOB_ID,
    number: 'REQ-2041',
    title: 'Northfield Commons building pad',
    customerId: 'northfield',
    project: 'Northfield Commons',
    address: '1400 Commons Parkway, Frisco, TX',
    size: [120, 60, 3],
    requestedBy: 'December 22',
    instructions: 'Keep the east entrance open for framing deliveries and haul all spoil off site.',
    missing: ['Soil report', 'Utility locate confirmation', 'Gate width at the east entrance'],
    receivedAt,
  });
