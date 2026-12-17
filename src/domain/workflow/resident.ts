import type { AppData, Household, Job, ResidentCommand, User } from '../types';

import { ensure, log, nextId } from './context';

type Of<T extends ResidentCommand['type']> = Extract<ResidentCommand, { type: T }>;

const norm = (text: string): string => text.trim().toLowerCase().replace(/\s+/g, ' ');

/** The roster household a resident's details match, if any. */
export function findHousehold(
  data: AppData,
  communityId: string,
  name: string,
  address: string,
  phone: string,
): Household | undefined {
  const digits = phone.replace(/\D/g, '');
  return data.households.find(
    (item) =>
      item.communityId === communityId &&
      norm(item.name) === norm(name) &&
      norm(item.address) === norm(address) &&
      digits.startsWith(item.phonePrefix),
  );
}

/** The person recorded in the history for a resident's action. */
export const residentActor = (household: Household): User => ({
  id: household.id,
  name: household.name,
  role: 'employee',
  title: 'Resident',
  available: false,
});

/** Placeholder verification: name, address and the first digits of the phone number must match the roster. */
export function registerResident(data: AppData, command: Of<'registerResident'>): void {
  ensure(
    data.communities.some((item) => item.id === command.communityId),
    'That community link is not valid.',
  );
  const household = findHousehold(data, command.communityId, command.name, command.address, command.phone);
  ensure(
    household,
    'Verification required: we could not match those details to the community roster. Check the name, address and first three phone digits.',
  );
  if (household.registered) return;
  household.registered = true;
  log(data, residentActor(household), `${household.name} registered from the community link`);
}

/**
 * Orders a fixed-price service. The first verified request is complimentary; later ones pay the configured
 * price. The job needs no estimate or approvals, so it is ready to schedule.
 */
export function requestService(data: AppData, command: Of<'requestService'>): void {
  const household = data.households.find((item) => item.id === command.householdId);
  ensure(household, 'Register first.');
  ensure(household.registered, 'Verification required: register with the community link first.');
  const community = data.communities.find((item) => item.id === household.communityId);
  ensure(
    community && community.serviceIds.includes(command.serviceId),
    'That service is not offered to this community.',
  );
  const service = data.services.find((item) => item.id === command.serviceId);
  ensure(service?.priceCents !== undefined, 'That service has no configured price.');
  const open = data.jobs.find(
    (job) => job.householdId === household.id && job.serviceId === service.id && job.stage !== 'released',
  );
  ensure(!open, `You already have an open request for ${service.name} (${open?.number}).`);
  const complimentary = !household.complimentaryJobId;
  const id = nextId(data, 'job');
  const job: Job = {
    id,
    number: `REQ-${3000 + data.jobs.length}`,
    title: `${service.name}, ${household.address}`,
    companyId: service.companyId,
    serviceId: service.id,
    customerId: community.customerId,
    householdId: household.id,
    project: community.name,
    address: household.address,
    stage: 'approved',
    request: {
      from: `${household.name} (resident)`,
      subject: `${service.name} requested`,
      body: `${household.name} at ${household.address} requested ${service.name.toLowerCase()} through the community link.`,
      receivedAt: data.now,
      lengthFt: 0,
      widthFt: 0,
      depthFt: 0,
      requestedBy: 'First available crew day',
      instructions: '',
      missing: [],
    },
    scope: [service.name],
    revision: 0,
    revisions: [],
    checklist: [],
    evidence: [],
    servicePrice: { cents: complimentary ? 0 : service.priceCents, complimentary },
  };
  data.jobs.push(job);
  if (complimentary) household.complimentaryJobId = id;
  log(
    data,
    residentActor(household),
    `${household.name} requested ${service.name} (${job.number}), ${complimentary ? 'complimentary first service' : 'standard price'}`,
    id,
    !complimentary,
  );
}
