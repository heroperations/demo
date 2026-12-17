import { day, hoursBetween, money } from '../format';
import { templateOf } from '../services';
import { crewFor } from '../subcontractors';
import type { AppData, Assignment, ChecklistTemplateItem, Command, Job, User } from '../types';
import { TRIPS_PER_TRUCK_PER_DAY } from '../weather';
import { jobDates, splitQuantity } from '../work';

import { ensure, findJob, log, nextId, requireAssigned, requireNoBlockers, requireStage } from './context';

type Of<T extends Command['type']> = Extract<Command, { type: T }>;

const MIN_SHIFT_HOURS = 0.25;
const MAX_SHIFT_HOURS = 14;
const ACTIVE = ['scheduled', 'dispatched', 'in_progress', 'submitted'];

export function schedule(data: AppData, actor: User, command: Of<'schedule'>): void {
  const job = findJob(data, command.jobId);
  const { approvalRequired } = templateOf(data, job);
  requireNoBlockers(data, job);
  const unready = (job.prerequisites ?? []).filter((item) => !item.done);
  ensure(unready.length === 0, `Finish the prerequisites first: ${unready.map((item) => item.label).join('; ')}.`);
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
  const trucksNeeded = approvalOrLoads(templateOf(data, job));
  ensure(
    Number.isInteger(command.truckCount) &&
      command.truckCount >= (trucksNeeded ? 1 : 0) &&
      command.truckCount <= (trucksNeeded ? data.trucks.length : 0),
    trucksNeeded ? `Choose between 1 and ${data.trucks.length} trucks.` : 'This service needs no trucks.',
  );
  if (job.dispatch) {
    job.dispatch = undefined;
    data.assignments = data.assignments.filter((item) => item.jobId !== job.id);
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

/** Counted hauling work needs trucks; fixed-price task services do not. */
const approvalOrLoads = (template: { unit: string }): boolean => template.unit === 'loads';

/** Jobs on overlapping work days that already hold any of the requested people or assets. */
function conflictFor(data: AppData, job: Job, ids: string[]): string | null {
  for (const other of data.jobs) {
    if (other.id === job.id || !other.dispatch || !ACTIVE.includes(other.stage)) continue;
    if (!jobDates(data, other).some((date) => jobDates(data, job).includes(date))) continue;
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

/** The first days' assignments: each work day's loads shared across the crew, or one task assignment each. */
function firstAssignments(data: AppData, job: Job, employeeIds: string[], actor: User): Assignment[] {
  const unit = templateOf(data, job).unit;
  const base = { jobId: job.id, unit, createdById: actor.id, createdAt: data.now };
  const make = (userId: string, date: string, targetQuantity: number): Assignment => ({
    ...base,
    id: nextId(data, 'asg'),
    userId,
    date,
    targetQuantity,
    status: 'active',
  });
  if (unit === 'tasks' || !job.estimate || !job.schedule) {
    return employeeIds.map((userId) => make(userId, job.schedule?.date ?? data.now.slice(0, 10), 0));
  }
  const perDay = job.schedule.truckCount * TRIPS_PER_TRUCK_PER_DAY;
  return jobDates(data, job).flatMap((date, day) =>
    splitQuantity(Math.min(perDay, job.estimate!.loads - day * perDay), employeeIds.length).flatMap((share, index) =>
      share > 0 ? [make(employeeIds[index], date, share)] : [],
    ),
  );
}

/** Required for work packages in a project. Only the Foreman or Owner can complete them. */
const FINAL_INSPECTION: ChecklistTemplateItem[] = [
  { id: 'insp-grade', label: 'Final inspection: grade and haul-off verified', required: true, kind: 'inspection' },
  { id: 'insp-site', label: 'Final inspection: site safe and entrance open', required: true, kind: 'inspection' },
];

export function dispatch(data: AppData, actor: User, command: Of<'dispatch'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'scheduled');
  requireNoBlockers(data, job);
  ensure(job.schedule, 'Schedule the job first.');
  const template = templateOf(data, job);
  ensure(
    !template.approvalRequired || job.financialApproval?.revision === job.revision,
    'The approved estimate is out of date.',
  );
  ensure(!template.locateRequired || job.locate, 'Confirm the utility locate before anyone is sent to dig.');
  ensure(data.users.find((u) => u.id === command.foremanId)?.role === 'foreman', 'Choose a Foreman.');
  ensure(command.employeeIds.length > 0, 'Assign at least one field employee.');
  const crew = crewFor(data, job).map((user) => user.id);
  ensure(
    command.employeeIds.every((id) => crew.includes(id)),
    job.outsourced
      ? 'Only the selected subcontractor\u2019s crew can be assigned to this job.'
      : 'Only field employees can be assigned to the crew.',
  );
  // A subcontractor brings its own trucks, drivers and equipment, so nothing of ours is held for it.
  if (!job.outsourced) {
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
      (template.unit === 'tasks' || command.equipmentIds.length > 0) &&
        command.equipmentIds.every((id) => data.equipment.some((e) => e.id === id)),
      'Assign at least one piece of equipment.',
    );
  }
  const off = [command.foremanId, ...command.employeeIds, ...command.driverIds]
    .map((id) => data.users.find((u) => u.id === id))
    .find((user) => user && !user.available);
  ensure(!off, `${off?.name} is marked off today.`);
  const unsent =
    template.unit === 'tasks' || job.outsourced
      ? undefined
      : job.inspection?.equipmentIds.find((id) => !command.equipmentIds.includes(id));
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
  job.checklist = [
    ...template.checklist,
    // A work package in a project is inspected by the Foreman before it can be closed.
    ...(job.projectId ? FINAL_INSPECTION : []),
  ].map((item) => ({ ...item, done: false }));
  data.assignments = data.assignments.filter((item) => item.jobId !== job.id);
  data.assignments.push(...firstAssignments(data, job, command.employeeIds, actor));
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

/** A fixed-price service is billed at its configured price on one line. */
function prepareServiceInvoice(data: AppData, actor: User, job: Job): void {
  const price = job.servicePrice;
  ensure(price && !price.complimentary, 'A complimentary service is not invoiced.');
  const service = data.services.find((item) => item.id === job.serviceId);
  data.invoices.push({
    id: nextId(data, 'inv'),
    number: `INV-${5010 + data.invoices.length + 1}`,
    jobId: job.id,
    status: 'draft',
    lines: [{ label: `${service?.name ?? 'Service'}, ${job.address}`, amountCents: price.cents }],
    totalCents: price.cents,
    preparedById: actor.id,
    preparedAt: data.now,
  });
  job.stage = 'invoiced';
  log(data, actor, `Prepared a draft invoice for ${job.number}: ${money(price.cents)}`, job.id, true);
}

export function prepareInvoice(data: AppData, actor: User, command: Of<'prepareInvoice'>): void {
  const job = findJob(data, command.jobId);
  const existing = data.invoices.find((invoice) => invoice.jobId === job.id);
  ensure(!existing, `${existing?.number} already exists for ${job.number}.`);
  requireStage(job, 'completed');
  ensure(job.completion && (job.estimate || job.servicePrice), 'Completion must be reviewed before invoicing.');
  if (!job.estimate) return prepareServiceInvoice(data, actor, job);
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
