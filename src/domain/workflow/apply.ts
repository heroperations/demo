import { can, COMMAND_CAPABILITY, ROLE_LABEL, rolesWith } from '../permissions';
import type { AppData, Command, ResidentCommand, Result, User } from '../types';

import { Blocked, ensure, findJob, log, nextId, requireStage, requireText } from './context';
import * as operations from './operations';
import * as planning from './planning';
import * as projects from './projects';
import * as resident from './resident';
import * as subcontractors from './subcontractors';
import * as work from './work';

function addEvidence(data: AppData, actor: User, command: Extract<Command, { type: 'addEvidence' }>): void {
  const job = findJob(data, command.jobId);
  if (actor.role === 'employee') {
    ensure(job.dispatch?.employeeIds.includes(actor.id), `${actor.name} is not assigned to ${job.number}.`);
    requireStage(job, 'in_progress');
  } else {
    requireStage(job, 'analyzed', 'estimated', 'in_progress');
  }
  const label = requireText(command.label, 'a short caption');
  job.evidence.push({
    id: nextId(data, 'ev'),
    label,
    image: command.image,
    category: command.category,
    byId: actor.id,
    at: data.now,
  });
  log(data, actor, `Added sample evidence to ${job.number}: ${label}`, job.id);
}

/** Roles come from the company the work belongs to; commands about no job use the active company. */
function companyFor(data: AppData, command: Command): string {
  const projectId =
    'projectId' in command
      ? command.projectId
      : 'blockerId' in command
        ? data.blockers.find((item) => item.id === command.blockerId)?.projectId
        : 'findingId' in command
          ? data.findings.find((item) => item.id === command.findingId)?.projectId
          : undefined;
  const project = data.projects.find((item) => item.id === projectId);
  if (project) return project.companyId;
  const jobId =
    'jobId' in command
      ? command.jobId
      : 'invoiceId' in command
        ? data.invoices.find((invoice) => invoice.id === command.invoiceId)?.jobId
        : undefined;
  return data.jobs.find((job) => job.id === jobId)?.companyId ?? data.activeCompanyId;
}

type Handler<T extends Command['type']> = (data: AppData, actor: User, command: Extract<Command, { type: T }>) => void;

const HANDLERS: { [T in Command['type']]: Handler<T> } = {
  ...planning,
  ...operations,
  ...projects,
  ...work,
  ...subcontractors,
  addEvidence,
};

/**
 * The only way business state changes. Every role, stage and data rule is checked here,
 * and a blocked command leaves the original data untouched.
 */
export function apply(current: AppData, actorId: string, command: Command): Result {
  const data = structuredClone(current);
  try {
    const actor = data.users.find((user) => user.id === actorId);
    ensure(actor, 'Unknown demonstration user.');
    const capability = COMMAND_CAPABILITY[command.type];
    const companyId = companyFor(data, command);
    ensure(
      can(data, actor.role, capability, companyId),
      `This action needs the ${rolesWith(data, capability, companyId)
        .map((role) => ROLE_LABEL[role])
        .join(' or ')} role.`,
    );
    data.now = new Date(Date.parse(data.now) + 60_000).toISOString();
    (HANDLERS[command.type] as (d: AppData, a: User, c: Command) => void)(data, actor, command);
    return { ok: true, data };
  } catch (error) {
    if (error instanceof Blocked) return { ok: false, reason: error.message };
    throw error;
  }
}

/** Resident commands act for a household, not a staff role. The same rules and clone-on-write apply. */
export function applyResident(current: AppData, command: ResidentCommand): Result {
  const data = structuredClone(current);
  try {
    data.now = new Date(Date.parse(data.now) + 60_000).toISOString();
    if (command.type === 'registerResident') resident.registerResident(data, command);
    else resident.requestService(data, command);
    return { ok: true, data };
  } catch (error) {
    if (error instanceof Blocked) return { ok: false, reason: error.message };
    throw error;
  }
}

/** Demo-only clock control, so time entries can be shown without waiting. */
export function advanceClock(current: AppData, minutes: number): AppData {
  return { ...current, now: new Date(Date.parse(current.now) + Math.max(0, minutes) * 60_000).toISOString() };
}

export function recordDemoEvent(current: AppData, actorId: string, summary: string): AppData {
  const data = structuredClone(current);
  const actor = data.users.find((user) => user.id === actorId);
  if (actor) log(data, actor, summary);
  return data;
}
