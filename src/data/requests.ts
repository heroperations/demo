import { gapsIn } from '../domain/extract';
import type { IncomingRequest, Job } from '../domain/types';

import { CUSTOMERS, COMPANY_ID, SERVICE_IDS } from './catalog';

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
  receivedAt: string;
  subject?: string;
  body?: string;
}

const feet = (value: number): string => (value === 1 ? 'foot' : 'feet');
const SUBJECTS = [
  (title: string) => `Quote for ${title}?`,
  (title: string) => `${title}: pricing and availability`,
  (title: string) => `Excavation needed, ${title}`,
  (title: string) => `Can you take on ${title}?`,
];

type Voice = (seed: JobSeed) => string;

/** Customers write differently. Each voice states the same facts in its own words. */
const VOICES: Voice[] = [
  ({ size: [l, w, d], address, requestedBy, instructions }) =>
    `We have a pad to dig at ${address}, around ${l} by ${w} feet, ${d} ${feet(d)} deep. Can you have it done by ${requestedBy}? ${instructions}`,
  ({ size: [l, w, d], address, requestedBy, instructions }) =>
    `Looking for a price on excavation at ${address}. Footprint is ${l} ft x ${w} ft and we need to cut ${d} ft. ${instructions} Our schedule has this wrapping up ${requestedBy}.`,
  ({ size: [l, w, d], address, requestedBy, instructions }) =>
    `${instructions} The work is at ${address}: roughly ${l}' by ${w}', ${d} ${feet(d)} down. The soil report is on file with our office. We are aiming for ${requestedBy}.`,
  ({ size: [l, w, d], address, requestedBy, instructions }) =>
    `Could your crew take on ${address}? Area is ${l} by ${w} ft with a depth of ${d} ft, needed before ${requestedBy}. We already called 811 for the locate. ${instructions}`,
];

export function jobFrom(seed: JobSeed): Job {
  const customer = CUSTOMERS.find((item) => item.id === seed.customerId)!;
  const [lengthFt, widthFt, depthFt] = seed.size;
  const body =
    seed.body ??
    [
      'Hello Ridgecrest team,',
      VOICES[Number(seed.number.slice(-1)) % VOICES.length](seed),
      `Thank you,\n${customer.contact}`,
    ].join('\n\n');
  const request: IncomingRequest = {
    from: `${customer.contact} <${customer.email}>`,
    subject: seed.subject ?? SUBJECTS[Number(seed.number.slice(-1)) % SUBJECTS.length](seed.title),
    body,
    receivedAt: seed.receivedAt,
    lengthFt,
    widthFt,
    depthFt,
    requestedBy: seed.requestedBy,
    instructions: seed.instructions,
    // Whatever the email does not say is a gap; nothing is listed by hand.
    missing: gapsIn(body),
  };
  return {
    id: seed.id,
    number: seed.number,
    title: seed.title,
    companyId: COMPANY_ID,
    serviceId: SERVICE_IDS.excavation,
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
    instructions: 'Keep the east entrance open for framing deliveries. Haul all spoil off site.',
    subject: 'Building pad at Northfield Commons, need it before the holidays',
    body: [
      'Hi Ridgecrest,',
      'Our framers are waiting on the building pad at 1400 Commons Parkway. It comes out to roughly 120 ft by 60 ft, and the engineer wants it taken about 3 ft deep.',
      'Any chance you can have it finished by December 22? Keep the east entrance open for framing deliveries. Haul all spoil off site.',
      'Thanks,\nAvery Quinn',
    ].join('\n\n'),
    receivedAt,
  });
