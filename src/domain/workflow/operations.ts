import { openRequired, progressOf, unlinkedEvidence } from '../checklist';
import { shortfalls } from '../completion';
import { day, hoursBetween, money } from '../format';
import { templateOf } from '../services';
import type { AppData, Command, Job, User } from '../types';
import { TRIPS_PER_TRUCK_PER_DAY, workDates, workDaysFor } from '../weather';

import { ensure, findJob, log, nextId, requireAssigned, requireStage, requireText } from './context';

type Of<T extends Command['type']> = Extract<Command, { type: T }>;

const MIN_SHIFT_HOURS = 0.25;
const MAX_SHIFT_HOURS = 14;
const ACTIVE = ['scheduled', 'dispatched', 'in_progress', 'submitted'];

export function schedule(data: AppData, actor: User, command: Of<'schedule'>): void {
  const job = findJob(data, command.jobId);
  const { approvalRequired } = templateOf(data, job);
  ensure(
    !approvalRequired ||
      (job.scopeApproval?.revision === job.revision &&
        job.pricingApproval?.revision === job.revision &&
        job.financialApproval?.revision === job.revision),
    'Scheduling needs the scope, pricing and financial approvals on the current revision.',
  );
  // Weather or availability can move dispatched work, as long as nobody has started. Prices stay approved.
  requireStage(job, 'approved', 'scheduled', 'dispatched');
  // Moving an already scheduled job keeps the same price, so the customer is not asked again.
  ensure(
    !approvalRequired || job.stage !== 'approved' || job.acceptance?.revision === job.revision,
    'Record the customer\u2019s acceptance before scheduling.',
  );
  ensure(!data.timeEntries.some((entry) => entry.jobId === job.id), 'Work has started, so the date is fixed.');
  ensure(/^\d{4}-\d{2}-\d{2}$/.test(command.date), 'Choose a work date.');
  ensure(command.date >= data.now.slice(0, 10), 'The work date cannot be in the past.');
  ensure(/^\d{2}:\d{2}$/.test(command.startTime), 'Choose a start time.');
  ensure(
    Number.isInteger(command.truckCount) && command.truckCount >= 1 && command.truckCount <= data.trucks.length,
    `Choose between 1 and ${data.trucks.length} trucks.`,
  );
  if (job.dispatch) {
    job.dispatch = undefined;
    log(data, actor, `Released the crew of ${job.number} to reschedule`, job.id);
  }
  job.schedule = {
    date: command.date,
    startTime: command.startTime,
    truckCount: command.truckCount,
    weatherRisk: data.weatherRisk,
  };
  job.stage = 'scheduled';
  log(data, actor, `Scheduled ${job.number} for ${day(command.date)} with ${command.truckCount} trucks`, job.id);
}

const datesOf = (job: Job): string[] =>
  job.schedule && job.estimate
    ? workDates(job.schedule.date, workDaysFor(job.estimate.loads, job.schedule.truckCount))
    : [];

/** Jobs on overlapping work days that already hold any of the requested people or assets. */
function conflictFor(data: AppData, job: Job, ids: string[]): string | null {
  for (const other of data.jobs) {
    if (other.id === job.id || !other.dispatch || !ACTIVE.includes(other.stage)) continue;
    if (!datesOf(other).some((date) => datesOf(job).includes(date))) continue;
    const { foremanId, employeeIds, truckIds, driverIds, equipmentIds } = other.dispatch;
    const held = [...employeeIds, ...truckIds, ...driverIds, ...equipmentIds];
    const clash = ids.find((id) => id !== foremanId && held.includes(id));
    if (clash) {
      const name = [...data.users, ...data.trucks, ...data.equipment].find((item) => item.id === clash)?.name;
      return `${name ?? clash} is already assigned to ${other.number} on those dates.`;
    }
  }
  return null;
}

export function dispatch(data: AppData, actor: User, command: Of<'dispatch'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'scheduled');
  ensure(job.schedule, 'Schedule the job first.');
  const template = templateOf(data, job);
  ensure(
    !template.approvalRequired || job.financialApproval?.revision === job.revision,
    'The approved estimate is out of date.',
  );
  ensure(!template.locateRequired || job.locate, 'Confirm the utility locate before anyone is sent to dig.');
  ensure(data.users.find((u) => u.id === command.foremanId)?.role === 'foreman', 'Choose a Foreman.');
  ensure(command.employeeIds.length > 0, 'Assign at least one field employee.');
  ensure(
    command.employeeIds.every((id) => {
      const user = data.users.find((u) => u.id === id);
      return user?.role === 'employee' && !user.driver;
    }),
    'Only field employees can be assigned to the crew.',
  );
  ensure(
    command.truckIds.length === job.schedule.truckCount &&
      command.truckIds.every((id) => data.trucks.some((t) => t.id === id)),
    `The schedule calls for exactly ${job.schedule.truckCount} trucks.`,
  );
  ensure(
    new Set(command.driverIds).size === command.truckIds.length &&
      command.driverIds.every((id) => data.users.find((u) => u.id === id)?.driver),
    `Assign one driver to each of the ${command.truckIds.length} trucks.`,
  );
  ensure(
    command.equipmentIds.length > 0 && command.equipmentIds.every((id) => data.equipment.some((e) => e.id === id)),
    'Assign at least one piece of equipment.',
  );
  const off = [command.foremanId, ...command.employeeIds, ...command.driverIds]
    .map((id) => data.users.find((u) => u.id === id))
    .find((user) => user && !user.available);
  ensure(!off, `${off?.name} is marked off today.`);
  const unsent = job.inspection?.equipmentIds.find((id) => !command.equipmentIds.includes(id));
  ensure(
    !unsent,
    `The price includes the ${data.equipment.find((e) => e.id === unsent)?.name}. Dispatch it, or revise the inspection.`,
  );
  const clash = conflictFor(data, job, [
    ...command.employeeIds,
    ...command.truckIds,
    ...command.driverIds,
    ...command.equipmentIds,
  ]);
  ensure(!clash, clash ?? '');
  job.dispatch = {
    foremanId: command.foremanId,
    employeeIds: [...command.employeeIds],
    truckIds: [...command.truckIds],
    driverIds: [...command.driverIds],
    equipmentIds: [...command.equipmentIds],
    at: data.now,
  };
  job.checklist = template.checklist.map((item) => ({ ...item, done: false }));
  job.stage = 'dispatched';
  log(
    data,
    actor,
    `Dispatched ${job.number}: ${command.employeeIds.length} crew, ${command.truckIds.length} trucks with drivers`,
    job.id,
  );
}

export function clockIn(data: AppData, actor: User, command: Of<'clockIn'>): void {
  const job = findJob(data, command.jobId);
  requireAssigned(job, actor);
  requireStage(job, 'dispatched', 'in_progress');
  ensure(
    job.schedule && data.now.slice(0, 10) >= job.schedule.date,
    `${job.number} is scheduled for ${job.schedule ? day(job.schedule.date) : 'a later date'}. You can clock in on the work day.`,
  );
  const open = data.timeEntries.find((entry) => entry.userId === actor.id && !entry.clockOut);
  ensure(!open, `${actor.name} is already clocked in. Clock out first.`);
  data.timeEntries.push({
    id: nextId(data, 'time'),
    jobId: job.id,
    userId: actor.id,
    clockIn: data.now,
    enteredById: actor.id,
  });
  job.stage = 'in_progress';
  log(data, actor, `${actor.name} clocked in on ${job.number}`, job.id);
}

export function clockOut(data: AppData, actor: User, command: Of<'clockOut'>): void {
  const job = findJob(data, command.jobId);
  requireAssigned(job, actor);
  const entry = data.timeEntries.find((e) => e.jobId === job.id && e.userId === actor.id && !e.clockOut);
  ensure(entry, 'You are not clocked in on this job.');
  const hours = hoursBetween(entry.clockIn, data.now);
  ensure(hours >= MIN_SHIFT_HOURS, 'A shift must be at least 15 minutes. Advance the demo clock first.');
  const capped = hours > MAX_SHIFT_HOURS;
  entry.clockOut = capped ? new Date(Date.parse(entry.clockIn) + MAX_SHIFT_HOURS * 3_600_000).toISOString() : data.now;
  log(
    data,
    actor,
    capped
      ? `${actor.name} left a shift open on ${job.number}; recorded the ${MAX_SHIFT_HOURS}-hour limit`
      : `${actor.name} clocked out of ${job.number} after ${hours} hours`,
    job.id,
  );
}

function findItem(job: Job, itemId: string) {
  const item = job.checklist.find((entry) => entry.id === itemId);
  ensure(item, 'That checklist item does not exist on this job.');
  return item;
}

export function completeChecklistItem(data: AppData, actor: User, command: Of<'completeChecklistItem'>): void {
  const job = findJob(data, command.jobId);
  requireAssigned(job, actor);
  requireStage(job, 'in_progress');
  const item = findItem(job, command.itemId);
  ensure(!item.done, `"${item.label}" is already done.`);
  if (item.kind === 'evidence') {
    // Without a named photo, the newest one not yet used by another item counts.
    const photo = command.evidenceId
      ? job.evidence.find((entry) => entry.id === command.evidenceId)
      : unlinkedEvidence(job)[0];
    ensure(photo, `Add a photo before marking "${item.label}" done.`);
    ensure(
      !job.checklist.some((other) => other.evidenceId === photo.id),
      'That photo is already attached to another item.',
    );
    item.evidenceId = photo.id;
  }
  item.done = true;
  item.doneById = actor.id;
  item.doneAt = data.now;
  log(data, actor, `${job.number}: ${item.label} done (${progressOf(job)}%)`, job.id);
}

export function reopenChecklistItem(data: AppData, actor: User, command: Of<'reopenChecklistItem'>): void {
  const job = findJob(data, command.jobId);
  requireAssigned(job, actor);
  requireStage(job, 'in_progress');
  const item = findItem(job, command.itemId);
  ensure(item.done, `"${item.label}" is not marked done.`);
  Object.assign(item, { done: false, doneById: undefined, doneAt: undefined, evidenceId: undefined });
  log(data, actor, `${job.number}: ${item.label} reopened (${progressOf(job)}%)`, job.id);
}

/** Records one work day's loads. Saving again the same day replaces that day's count. */
export function recordLoads(data: AppData, actor: User, command: Of<'recordLoads'>): void {
  const job = findJob(data, command.jobId);
  if (actor.role === 'employee') requireAssigned(job, actor);
  requireStage(job, 'in_progress', 'submitted');
  ensure(Number.isInteger(command.loads) && command.loads >= 0, 'Loads must be a whole number, zero or more.');
  const limit = (job.schedule?.truckCount ?? 0) * TRIPS_PER_TRUCK_PER_DAY;
  ensure(command.loads <= limit, `${job.schedule?.truckCount} trucks can haul at most ${limit} loads in a day.`);
  job.loadLog = { ...job.loadLog, [data.now.slice(0, 10)]: command.loads };
  job.actualLoads = Object.values(job.loadLog).reduce((sum, loads) => sum + loads, 0);
  log(data, actor, `Recorded ${command.loads} loads for the day on ${job.number}`, job.id);
}

export function addCrewTime(data: AppData, actor: User, command: Of<'addCrewTime'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'in_progress', 'submitted');
  ensure(job.dispatch?.foremanId === actor.id, 'Only the assigned Foreman can enter crew time.');
  ensure(job.dispatch.employeeIds.includes(command.userId), 'That person is not assigned to this job.');
  ensure(
    command.hours >= MIN_SHIFT_HOURS && command.hours <= MAX_SHIFT_HOURS,
    `Enter between ${MIN_SHIFT_HOURS} and ${MAX_SHIFT_HOURS} hours.`,
  );
  const end = Date.parse(data.now);
  const start = end - command.hours * 3_600_000;
  ensure(
    !data.timeEntries.some(
      (e) => e.userId === command.userId && Date.parse(e.clockIn) < end && Date.parse(e.clockOut ?? data.now) > start,
    ),
    'That person already has time recorded for those hours.',
  );
  data.timeEntries.push({
    id: nextId(data, 'time'),
    jobId: job.id,
    userId: command.userId,
    clockIn: new Date(start).toISOString(),
    clockOut: data.now,
    enteredById: actor.id,
  });
  const name = data.users.find((u) => u.id === command.userId)?.name;
  log(data, actor, `Entered ${command.hours} crew hours for ${name} on ${job.number}`, job.id);
}

export function submitWork(data: AppData, actor: User, command: Of<'submitWork'>): void {
  const job = findJob(data, command.jobId);
  requireAssigned(job, actor);
  requireStage(job, 'in_progress');
  const entries = data.timeEntries.filter((entry) => entry.jobId === job.id);
  ensure(
    entries.every((entry) => entry.clockOut),
    'Everyone must clock out before the work is submitted.',
  );
  ensure(entries.length > 0, 'Record time on this job before submitting it.');
  const open = openRequired(job);
  ensure(open.length === 0, `Finish the checklist before submitting: ${open.map((item) => item.label).join('; ')}.`);
  job.submission = { byId: actor.id, at: data.now, note: command.note.trim() };
  job.stage = 'submitted';
  log(data, actor, `Submitted ${job.number} for completion review`, job.id);
}

export function approveCompletion(data: AppData, actor: User, command: Of<'approveCompletion'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'submitted');
  const entries = data.timeEntries.filter((entry) => entry.jobId === job.id);
  ensure(entries.length > 0 && entries.every((entry) => entry.clockOut), 'Time records are incomplete.');
  const short = shortfalls(data, job);
  const override = command.override?.trim() ?? '';
  if (short.length > 0) {
    ensure(
      override,
      `The record falls short of the approved work: ${short.join('; ')}. Return it, or the Owner can accept the shortfall with a reason.`,
    );
    ensure(actor.role === 'owner', 'Only the Owner can accept a shortfall.');
    ensure(override.length >= 10, 'Give a reason of at least 10 characters for accepting the shortfall.');
  }
  job.completion = {
    byId: actor.id,
    at: data.now,
    revision: job.revision,
    comment: command.comment.trim(),
    override: short.length > 0 ? override : undefined,
  };
  job.stage = 'completed';
  log(data, actor, `Approved completion of ${job.number}`, job.id);
  if (short.length > 0) log(data, actor, `Accepted a shortfall (${short.join('; ')}): ${override}`, job.id);
}

export function returnWork(data: AppData, actor: User, command: Of<'returnWork'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'submitted');
  job.returnNote = requireText(command.comment, 'what is unresolved');
  job.submission = undefined;
  // The reviewer's note points at unfinished work, so the last required item goes back to the crew.
  const last = [...job.checklist].reverse().find((item) => item.required);
  if (last) Object.assign(last, { done: false, doneById: undefined, doneAt: undefined, evidenceId: undefined });
  job.stage = 'in_progress';
  log(data, actor, `Returned ${job.number} to the crew: ${job.returnNote}`, job.id);
}

export function prepareInvoice(data: AppData, actor: User, command: Of<'prepareInvoice'>): void {
  const job = findJob(data, command.jobId);
  const existing = data.invoices.find((invoice) => invoice.jobId === job.id);
  ensure(!existing, `${existing?.number} already exists for ${job.number}.`);
  requireStage(job, 'completed');
  ensure(job.completion && job.estimate, 'Completion must be reviewed before invoicing.');
  // Contingency is part of the approved price, so it is spread across billable lines.
  const { lines, totalCents } = job.estimate;
  const overhead = lines.filter((l) => l.key === 'contingency');
  const billable = lines.filter((l) => !overhead.includes(l));
  const directCents = billable.reduce((sum, l) => sum + l.amountCents, 0);
  let remaining = totalCents;
  const invoiceLines = billable.map((line, index) => {
    const amountCents =
      index === billable.length - 1 ? remaining : Math.round((totalCents * line.amountCents) / directCents);
    remaining -= amountCents;
    return { label: `${line.label} (${line.detail})`, amountCents };
  });
  data.invoices.push({
    id: nextId(data, 'inv'),
    number: `INV-${5010 + data.invoices.length + 1}`,
    jobId: job.id,
    status: 'draft',
    lines: invoiceLines,
    totalCents,
    preparedById: actor.id,
    preparedAt: data.now,
  });
  job.stage = 'invoiced';
  log(data, actor, `Prepared a draft invoice for ${job.number}: ${money(totalCents)}`, job.id, true);
}

export function releaseInvoice(data: AppData, actor: User, command: Of<'releaseInvoice'>): void {
  const invoice = data.invoices.find((item) => item.id === command.invoiceId);
  ensure(invoice, 'That invoice does not exist.');
  ensure(invoice.status === 'draft', `${invoice.number} has already been released.`);
  const job = findJob(data, invoice.jobId);
  requireStage(job, 'invoiced');
  invoice.status = 'released';
  invoice.releasedById = actor.id;
  invoice.releasedAt = data.now;
  job.stage = 'released';
  log(data, actor, `Released ${invoice.number} (simulated, nothing was sent)`, job.id);
}
