import { day, hoursBetween, money } from '../format';
import type { AppData, Command, Job, User } from '../types';

import { ensure, findJob, log, nextId, requireAssigned, requireStage, requireText } from './context';

type Of<T extends Command['type']> = Extract<Command, { type: T }>;

const MIN_SHIFT_HOURS = 0.25;
const ACTIVE = ['scheduled', 'dispatched', 'in_progress', 'submitted'];

export function schedule(data: AppData, actor: User, command: Of<'schedule'>): void {
  const job = findJob(data, command.jobId);
  ensure(
    job.ownerApproval?.revision === job.revision && job.foremanApproval?.revision === job.revision,
    'Scheduling needs both approvals on the current estimate revision.',
  );
  requireStage(job, 'approved', 'scheduled');
  ensure(/^\d{4}-\d{2}-\d{2}$/.test(command.date), 'Choose a work date.');
  ensure(command.date >= data.now.slice(0, 10), 'The work date cannot be in the past.');
  ensure(/^\d{2}:\d{2}$/.test(command.startTime), 'Choose a start time.');
  ensure(
    Number.isInteger(command.truckCount) && command.truckCount >= 1 && command.truckCount <= data.trucks.length,
    `Choose between 1 and ${data.trucks.length} trucks.`,
  );
  job.schedule = {
    date: command.date,
    startTime: command.startTime,
    truckCount: command.truckCount,
    weatherRisk: data.weatherRisk,
  };
  job.stage = 'scheduled';
  log(data, actor, `Scheduled ${job.number} for ${day(command.date)} with ${command.truckCount} trucks`, job.id);
}

/** Jobs on the same date that already hold any of the requested people or assets. */
function conflictFor(data: AppData, job: Job, ids: string[]): string | null {
  for (const other of data.jobs) {
    if (other.id === job.id || !other.dispatch || !ACTIVE.includes(other.stage)) continue;
    if (other.schedule?.date !== job.schedule?.date) continue;
    const { foremanId, employeeIds, truckIds, equipmentIds } = other.dispatch;
    const held = [...employeeIds, ...truckIds, ...equipmentIds];
    const clash = ids.find((id) => id !== foremanId && held.includes(id));
    if (clash) {
      const name = [...data.users, ...data.trucks, ...data.equipment].find((item) => item.id === clash)?.name;
      return `${name ?? clash} is already assigned to ${other.number} on that date.`;
    }
  }
  return null;
}

export function dispatch(data: AppData, actor: User, command: Of<'dispatch'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'scheduled');
  ensure(job.schedule, 'Schedule the job first.');
  ensure(job.ownerApproval?.revision === job.revision, 'The approved estimate is out of date.');
  ensure(data.users.find((u) => u.id === command.foremanId)?.role === 'foreman', 'Choose a Foreman.');
  ensure(command.employeeIds.length > 0, 'Assign at least one field employee.');
  ensure(
    command.employeeIds.every((id) => data.users.find((u) => u.id === id)?.role === 'employee'),
    'Only field employees can be assigned to the crew.',
  );
  ensure(
    command.truckIds.length === job.schedule.truckCount &&
      command.truckIds.every((id) => data.trucks.some((t) => t.id === id)),
    `The schedule calls for exactly ${job.schedule.truckCount} trucks.`,
  );
  ensure(
    command.equipmentIds.length > 0 && command.equipmentIds.every((id) => data.equipment.some((e) => e.id === id)),
    'Assign at least one piece of equipment.',
  );
  const clash = conflictFor(data, job, [...command.employeeIds, ...command.truckIds, ...command.equipmentIds]);
  ensure(!clash, clash ?? '');
  job.dispatch = {
    foremanId: command.foremanId,
    employeeIds: [...command.employeeIds],
    truckIds: [...command.truckIds],
    equipmentIds: [...command.equipmentIds],
    at: data.now,
  };
  job.stage = 'dispatched';
  log(data, actor, `Dispatched ${job.number} to ${command.employeeIds.length} crew member(s)`, job.id);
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
  entry.clockOut = data.now;
  log(data, actor, `${actor.name} clocked out of ${job.number} after ${hours} hours`, job.id);
}

export function updateProgress(data: AppData, actor: User, command: Of<'updateProgress'>): void {
  const job = findJob(data, command.jobId);
  requireAssigned(job, actor);
  requireStage(job, 'in_progress');
  ensure(command.percent >= 0 && command.percent <= 100, 'Progress must be between 0 and 100.');
  job.progress = Math.round(command.percent);
  job.progressNotes.push({ at: data.now, byId: actor.id, note: command.note.trim(), percent: job.progress });
  log(data, actor, `${job.number} progress ${job.progress}%`, job.id);
}

export function recordLoads(data: AppData, actor: User, command: Of<'recordLoads'>): void {
  const job = findJob(data, command.jobId);
  if (actor.role === 'employee') requireAssigned(job, actor);
  requireStage(job, 'in_progress', 'submitted');
  ensure(Number.isInteger(command.loads) && command.loads >= 0, 'Loads must be a whole number, zero or more.');
  job.actualLoads = command.loads;
  log(data, actor, `Recorded ${command.loads} hauled loads on ${job.number}`, job.id);
}

export function addCrewTime(data: AppData, actor: User, command: Of<'addCrewTime'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'in_progress', 'submitted');
  ensure(job.dispatch?.foremanId === actor.id, 'Only the assigned Foreman can enter crew time.');
  ensure(job.dispatch.employeeIds.includes(command.userId), 'That person is not assigned to this job.');
  ensure(command.hours >= MIN_SHIFT_HOURS && command.hours <= 16, 'Enter between 0.25 and 16 hours.');
  const end = Date.parse(data.now);
  data.timeEntries.push({
    id: nextId(data, 'time'),
    jobId: job.id,
    userId: command.userId,
    clockIn: new Date(end - command.hours * 3_600_000).toISOString(),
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
  ensure(job.progress === 100, 'Set progress to 100% before submitting.');
  job.submission = { byId: actor.id, at: data.now, note: command.note.trim() };
  job.stage = 'submitted';
  log(data, actor, `Submitted ${job.number} for completion review`, job.id);
}

export function approveCompletion(data: AppData, actor: User, command: Of<'approveCompletion'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'submitted');
  const entries = data.timeEntries.filter((entry) => entry.jobId === job.id);
  ensure(entries.length > 0 && entries.every((entry) => entry.clockOut), 'Time records are incomplete.');
  job.completion = { byId: actor.id, at: data.now, revision: job.revision, comment: command.comment.trim() };
  job.stage = 'completed';
  log(data, actor, `Approved completion of ${job.number}`, job.id);
}

export function returnWork(data: AppData, actor: User, command: Of<'returnWork'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'submitted');
  job.returnNote = requireText(command.comment, 'what is unresolved');
  job.submission = undefined;
  job.progress = 90;
  job.stage = 'in_progress';
  log(data, actor, `Returned ${job.number} to the crew: ${job.returnNote}`, job.id);
}

export function prepareInvoice(data: AppData, actor: User, command: Of<'prepareInvoice'>): void {
  const job = findJob(data, command.jobId);
  const existing = data.invoices.find((invoice) => invoice.jobId === job.id);
  ensure(!existing, `${existing?.number} already exists for ${job.number}.`);
  requireStage(job, 'completed');
  ensure(job.completion && job.estimate, 'Completion must be reviewed before invoicing.');
  // Margin and contingency are part of the approved price, so they are spread across billable lines.
  const { lines, totalCents } = job.estimate;
  const overhead = lines.filter((l) => l.key === 'margin' || l.key === 'contingency');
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
  log(data, actor, `Prepared a draft invoice for ${job.number}: ${money(totalCents)}`, job.id);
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
