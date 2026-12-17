import { checklistProgress, unlinkedEvidence } from '../checklist';
import { shortfalls } from '../completion';
import { templateOf } from '../services';
import { crewFor } from '../subcontractors';
import type { AppData, Assignment, Command, Job, User, WorkReport } from '../types';
import {
  assignmentsOf,
  jobDates,
  awaitingVerification,
  currentReport,
  dailyLoadLimit,
  hoursOnDay,
  outstandingOf,
  readyToClose,
  splitQuantity,
} from '../work';

import { ensure, findJob, log, nextId, requireAssigned, requireStage, requireText } from './context';

type Of<T extends Command['type']> = Extract<Command, { type: T }>;

/** Moves a job between "on site" and "ready to close" as reports and checklist items change. */
export function syncStage(data: AppData, actor: User, job: Job): void {
  if (job.stage === 'in_progress' && readyToClose(data, job)) {
    job.stage = 'submitted';
    log(data, actor, `All work on ${job.number} is verified. Ready for final closure.`, job.id);
  } else if (job.stage === 'submitted' && !readyToClose(data, job)) {
    job.stage = 'in_progress';
    log(data, actor, `${job.number} has work outstanding again.`, job.id);
  }
}

function findItem(job: Job, itemId: string) {
  const item = job.checklist.find((entry) => entry.id === itemId);
  ensure(item, 'That checklist item does not exist on this job.');
  return item;
}

export function completeChecklistItem(data: AppData, actor: User, command: Of<'completeChecklistItem'>): void {
  const job = findJob(data, command.jobId);
  requireAssigned(job, actor);
  requireStage(job, 'in_progress', 'submitted');
  const item = findItem(job, command.itemId);
  ensure(item.kind !== 'inspection', 'Only the Foreman can complete the final inspection.');
  ensure(!item.done, `"${item.label}" is already done.`);
  if (item.kind === 'evidence') {
    // Without a named photo, the newest field photo not yet used by another item counts.
    const fits = (photo: { category?: string }) => !item.category || photo.category === item.category;
    const photo = command.evidenceId
      ? job.evidence.find((entry) => entry.id === command.evidenceId)
      : unlinkedEvidence(job).find(fits);
    ensure(photo, `Add ${item.category ? `a "${item.category}" ` : 'a '}photo before marking "${item.label}" done.`);
    ensure(fits(photo), `"${item.label}" needs a photo categorised "${item.category}".`);
    ensure(
      !job.checklist.some((other) => other.evidenceId === photo.id),
      'That photo is already attached to another item.',
    );
    item.evidenceId = photo.id;
  }
  item.done = true;
  item.doneById = actor.id;
  item.doneAt = data.now;
  log(data, actor, `${job.number}: ${item.label} done (${checklistProgress(job)}%)`, job.id);
  syncStage(data, actor, job);
}

/** The Foreman or Owner completes a final inspection item once all reported work is verified. */
export function completeInspection(data: AppData, actor: User, command: Of<'completeInspection'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'in_progress', 'submitted');
  const item = findItem(job, command.itemId);
  ensure(item.kind === 'inspection', 'That item is not a final inspection item.');
  ensure(!item.done, `"${item.label}" is already done.`);
  ensure(awaitingVerification(data, job).length === 0, 'Verify every reported day before the final inspection.');
  const left = outstandingOf(data, job);
  ensure(left.remaining === 0, `${left.remaining} loads are still outstanding. Schedule and finish them first.`);
  Object.assign(item, { done: true, doneById: actor.id, doneAt: data.now });
  log(data, actor, `${job.number}: ${item.label} complete`, job.id);
  syncStage(data, actor, job);
}

export function reopenChecklistItem(data: AppData, actor: User, command: Of<'reopenChecklistItem'>): void {
  const job = findJob(data, command.jobId);
  requireAssigned(job, actor);
  requireStage(job, 'in_progress', 'submitted');
  const item = findItem(job, command.itemId);
  ensure(item.done, `"${item.label}" is not marked done.`);
  Object.assign(item, { done: false, doneById: undefined, doneAt: undefined, evidenceId: undefined });
  log(data, actor, `${job.number}: ${item.label} reopened (${checklistProgress(job)}%)`, job.id);
  syncStage(data, actor, job);
}

const assignmentOn = (data: AppData, jobId: string, userId: string, date: string): Assignment | undefined =>
  data.assignments.find(
    (item) => item.jobId === jobId && item.userId === userId && item.date === date && item.status === 'active',
  );

/** An employee reports what they actually did. Each person reports on their own assignment. */
export function submitWorkReport(data: AppData, actor: User, command: Of<'submitWorkReport'>): void {
  const job = findJob(data, command.jobId);
  requireAssigned(job, actor);
  requireStage(job, 'in_progress');
  const assignment = assignmentOn(data, job.id, actor.id, command.date);
  ensure(assignment, `${actor.name} has no assignment on that day.`);
  ensure(command.date <= data.now.slice(0, 10), 'That work day has not happened yet.');
  ensure(!currentReport(data, assignment), 'A report for that assignment is already on record.');
  ensure(
    !data.timeEntries.some((entry) => entry.jobId === job.id && entry.userId === actor.id && !entry.clockOut),
    'Clock out before submitting your report.',
  );
  const note = command.note.trim();
  const incomplete = [...new Set(command.incompleteTasks ?? [])];
  ensure(
    incomplete.every((id) => job.checklist.some((item) => item.id === id && !item.done)),
    'Only tasks that are still open can be listed as incomplete.',
  );
  const counted = assignment.unit === 'loads';
  const quantity = counted ? command.quantity : 0;
  if (counted) {
    ensure(Number.isInteger(quantity) && quantity >= 0, 'Loads must be a whole number, zero or more.');
    ensure(
      quantity > 0 || note.length >= 10,
      'Explain why no loads were completed (at least 10 characters), so the work can be rescheduled.',
    );
    const others = data.workReports
      .filter((item) => item.jobId === job.id && item.date === command.date && item.status !== 'returned')
      .reduce((sum, item) => sum + item.quantity, 0);
    ensure(
      others + quantity <= dailyLoadLimit(job),
      `${job.schedule?.truckCount} trucks can haul at most ${dailyLoadLimit(job)} loads in a day.`,
    );
  }
  data.workReports.push({
    id: nextId(data, 'rep'),
    assignmentId: assignment.id,
    jobId: job.id,
    userId: actor.id,
    date: command.date,
    quantity,
    note,
    issue: command.issue?.trim() || undefined,
    incompleteTasks: incomplete.length > 0 ? incomplete : undefined,
    hours: hoursOnDay(data, job.id, actor.id, command.date),
    evidenceMissing: !job.evidence.some((item) => item.byId === actor.id && item.at.slice(0, 10) === command.date),
    status: 'submitted',
    submittedAt: data.now,
  });
  log(
    data,
    actor,
    counted
      ? `${actor.name} reported ${quantity} of ${assignment.targetQuantity} loads on ${job.number}`
      : `${actor.name} reported their work on ${job.number}`,
    job.id,
  );
}

function findSubmitted(data: AppData, jobId: string, userId: string, date: string): WorkReport {
  const assignment = assignmentOn(data, jobId, userId, date);
  const report = assignment && currentReport(data, assignment);
  ensure(report?.status === 'submitted', 'There is no report waiting for review for that person and day.');
  return report;
}

export function verifyWorkReport(data: AppData, actor: User, command: Of<'verifyWorkReport'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'in_progress');
  const report = findSubmitted(data, job.id, command.userId, command.date);
  Object.assign(report, {
    status: 'verified',
    verifiedById: actor.id,
    verifiedAt: data.now,
    reviewNote: command.comment.trim(),
  });
  const name = data.users.find((u) => u.id === report.userId)?.name;
  log(data, actor, `Verified ${name}'s report of ${report.quantity} on ${job.number}`, job.id);
  syncStage(data, actor, job);
}

export function returnWorkReport(data: AppData, actor: User, command: Of<'returnWorkReport'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'in_progress');
  const report = findSubmitted(data, job.id, command.userId, command.date);
  const reason = requireText(command.comment, 'what needs correcting');
  Object.assign(report, { status: 'returned', reviewNote: reason });
  const name = data.users.find((u) => u.id === report.userId)?.name;
  log(data, actor, `Returned ${name}'s report on ${job.number}: ${reason}`, job.id);
}

const HOLDING = ['scheduled', 'dispatched', 'in_progress', 'submitted'];

/** A follow-up day is refused when another job already holds this job's trucks, drivers or equipment that day. */
function requireAssetsFree(data: AppData, job: Job, date: string): void {
  if (!job.dispatch) return;
  const mine = [...job.dispatch.truckIds, ...job.dispatch.driverIds, ...job.dispatch.equipmentIds];
  for (const other of data.jobs) {
    if (other.id === job.id || !other.dispatch || !HOLDING.includes(other.stage)) continue;
    if (!jobDates(data, other).includes(date)) continue;
    const held = [...other.dispatch.truckIds, ...other.dispatch.driverIds, ...other.dispatch.equipmentIds];
    const clash = mine.find((id) => held.includes(id));
    if (clash) {
      const name = [...data.trucks, ...data.equipment, ...data.users].find((item) => item.id === clash)?.name;
      ensure(false, `${name ?? clash} is already assigned to ${other.number} on that day.`);
    }
  }
}

/** Schedules more of the outstanding work, with the same or different people. No new approvals are needed. */
export function assignFollowUp(data: AppData, actor: User, command: Of<'assignFollowUp'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'in_progress');
  const left = outstandingOf(data, job);
  ensure(left.remaining > 0 || left.openItems.length > 0, 'Nothing is outstanding on this job.');
  ensure(/^\d{4}-\d{2}-\d{2}$/.test(command.date), 'Choose a work date.');
  ensure(command.date >= data.now.slice(0, 10), 'The work date cannot be in the past.');
  ensure(command.userIds.length > 0, 'Choose at least one field employee.');
  ensure(new Set(command.userIds).size === command.userIds.length, 'Each person can be chosen once.');
  let quantity = 0;
  if (left.unit === 'loads') {
    quantity = command.targetQuantity;
    ensure(Number.isInteger(quantity) && quantity >= 1, 'Enter how many loads to assign.');
    const planned = data.assignments
      .filter(
        (item) =>
          item.jobId === job.id &&
          item.status === 'active' &&
          item.date >= data.now.slice(0, 10) &&
          !currentReport(data, item),
      )
      .reduce((sum, item) => sum + item.targetQuantity, 0);
    ensure(quantity + planned <= left.remaining, `Only ${Math.max(0, left.remaining - planned)} loads are unassigned.`);
    ensure(
      quantity <= dailyLoadLimit(job),
      `${job.schedule?.truckCount} trucks can haul at most ${dailyLoadLimit(job)} loads in a day.`,
    );
  }
  requireAssetsFree(data, job, command.date);
  const shares = splitQuantity(quantity, command.userIds.length);
  command.userIds.forEach((userId, index) => {
    const user = data.users.find((item) => item.id === userId);
    ensure(
      user && crewFor(data, job).some((member) => member.id === user.id),
      job.outsourced
        ? 'Only the selected subcontractor\u2019s crew can be assigned.'
        : 'Only field employees can be assigned.',
    );
    ensure(user.available, `${user.name} is marked off today.`);
    ensure(!assignmentOn(data, job.id, userId, command.date), `${user.name} already has an assignment on that day.`);
    const clash = data.assignments.find(
      (item) =>
        item.userId === userId &&
        item.date === command.date &&
        item.jobId !== job.id &&
        item.status === 'active' &&
        !currentReport(data, item),
    );
    ensure(
      !clash,
      `${user.name} is already assigned to ${data.jobs.find((j) => j.id === clash?.jobId)?.number} that day.`,
    );
    if (left.unit === 'loads') ensure(shares[index] > 0, 'Assign at least one load to each person.');
  });
  command.userIds.forEach((userId, index) => {
    data.assignments.push({
      id: nextId(data, 'asg'),
      jobId: job.id,
      userId,
      date: command.date,
      unit: left.unit,
      targetQuantity: shares[index],
      createdById: actor.id,
      createdAt: data.now,
      status: 'active',
    });
    if (job.dispatch && !job.dispatch.employeeIds.includes(userId)) job.dispatch.employeeIds.push(userId);
  });
  log(data, actor, `Assigned ${command.userIds.length} people on ${command.date} for ${job.number}`, job.id);
}

/**
 * Moves one person's unreported assignment to someone else, or takes it off them so the loads become unassigned
 * again. Reported work stays with whoever did it.
 */
export function reassignWork(data: AppData, actor: User, command: Of<'reassignWork'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'in_progress');
  const item = assignmentOn(data, job.id, command.fromUserId, command.date);
  ensure(item, 'That person has no assignment on that day.');
  ensure(!currentReport(data, item), 'That work is already reported; return the report to change it.');
  ensure(
    !data.timeEntries.some((entry) => entry.jobId === job.id && entry.userId === item.userId && !entry.clockOut),
    'That person is still clocked in.',
  );
  const from = data.users.find((user) => user.id === item.userId);
  if (command.toUserId) {
    const to = data.users.find((user) => user.id === command.toUserId);
    ensure(
      to && crewFor(data, job).some((member) => member.id === to.id),
      job.outsourced
        ? 'Only the selected subcontractor\u2019s crew can be assigned.'
        : 'Only field employees can be assigned.',
    );
    ensure(to.available, `${to.name} is marked off today.`);
    ensure(!assignmentOn(data, job.id, to.id, item.date), `${to.name} already has an assignment on that day.`);
    const clash = data.assignments.find(
      (other) =>
        other.userId === to.id &&
        other.date === item.date &&
        other.jobId !== job.id &&
        other.status === 'active' &&
        !currentReport(data, other),
    );
    ensure(
      !clash,
      `${to.name} is already assigned to ${data.jobs.find((j) => j.id === clash?.jobId)?.number} that day.`,
    );
    // The old record stays as history and points to its replacement.
    const replacement: Assignment = {
      ...item,
      id: nextId(data, 'asg'),
      userId: to.id,
      createdById: actor.id,
      createdAt: data.now,
      status: 'active',
      replacedById: undefined,
    };
    item.status = 'reassigned';
    item.replacedById = replacement.id;
    data.assignments.push(replacement);
    if (job.dispatch && !job.dispatch.employeeIds.includes(to.id)) job.dispatch.employeeIds.push(to.id);
    log(data, actor, `Moved ${from?.name}'s ${item.date} assignment to ${to.name} on ${job.number}`, job.id);
  } else {
    item.status = 'removed';
    log(data, actor, `Removed ${from?.name} from ${item.date} on ${job.number}`, job.id);
  }
}

/**
 * Management moves quantity between the people assigned on one day. The day's total does not change, everyone
 * keeps at least one load, and the day stays within what the trucks can haul.
 */
export function adjustTargets(data: AppData, actor: User, command: Of<'adjustTargets'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'in_progress');
  ensure(templateOf(data, job).unit === 'loads', 'Only counted work has quantities to adjust.');
  ensure(command.targets.length > 0, 'Choose the people whose targets change.');
  ensure(new Set(command.targets.map((t) => t.userId)).size === command.targets.length, 'Each person appears once.');
  const items = command.targets.map((target) => {
    const item = assignmentOn(data, job.id, target.userId, command.date);
    ensure(
      item,
      `${data.users.find((u) => u.id === target.userId)?.name ?? 'That person'} has no assignment that day.`,
    );
    ensure(!currentReport(data, item), 'Reported work cannot be adjusted; return the report first.');
    ensure(
      Number.isInteger(target.quantity) && target.quantity >= 1,
      'Each person keeps at least one load, as a whole number.',
    );
    return { item, quantity: target.quantity };
  });
  const before = items.reduce((sum, entry) => sum + entry.item.targetQuantity, 0);
  const after = items.reduce((sum, entry) => sum + entry.quantity, 0);
  ensure(after === before, `The day's total must stay ${before} loads. These targets add up to ${after}.`);
  for (const { item, quantity } of items) {
    item.originalTarget ??= item.targetQuantity;
    item.targetQuantity = quantity;
  }
  const dayTotal = assignmentsOf(data, job)
    .filter((item) => item.date === command.date)
    .reduce((sum, item) => sum + item.targetQuantity, 0);
  ensure(
    dayTotal <= dailyLoadLimit(job),
    `${job.schedule?.truckCount} trucks can haul at most ${dailyLoadLimit(job)} loads in a day.`,
  );
  log(
    data,
    actor,
    `Adjusted individual targets on ${command.date} for ${job.number} (total unchanged at ${after})`,
    job.id,
  );
}

/** Anyone on the job records an operational issue or work left incomplete. */
export function recordIssue(data: AppData, actor: User, command: Of<'recordIssue'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'dispatched', 'in_progress', 'submitted');
  if (actor.role === 'employee') requireAssigned(job, actor);
  const text = requireText(command.text, 'a description');
  job.issues = [
    ...(job.issues ?? []),
    { id: nextId(data, 'iss'), text, kind: command.kind, byId: actor.id, at: data.now },
  ];
  log(
    data,
    actor,
    `${command.kind === 'issue' ? 'Issue' : 'Incomplete work'} recorded on ${job.number}: ${text}`,
    job.id,
  );
}

/**
 * Final closure. Normal closure needs everything verified. The Owner can close early only with a
 * written reason, which stays on the record.
 */
export function closeJob(data: AppData, actor: User, command: Of<'closeJob'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'in_progress', 'submitted');
  ensure(job.estimate || job.servicePrice, 'The job has no approved estimate or service price.');
  const entries = data.timeEntries.filter((entry) => entry.jobId === job.id);
  ensure(entries.length > 0 && entries.every((entry) => entry.clockOut), 'Time records are incomplete.');
  ensure(
    awaitingVerification(data, job).length === 0,
    'Verify or return the work reports that are waiting before closing the job.',
  );
  const outstanding = job.stage === 'in_progress';
  const justification = command.justification?.trim() ?? '';
  if (outstanding) {
    ensure(
      justification.length >= 10,
      `Work is still outstanding (${shortfalls(data, job).join('; ')}). Schedule the rest, or give a reason of at least 10 characters for closing early.`,
    );
  }
  job.completion = {
    byId: actor.id,
    at: data.now,
    revision: job.revision,
    comment: command.comment.trim(),
    override: outstanding ? justification : undefined,
    variance: shortfalls(data, job).join('; ') || undefined,
  };
  job.stage = 'completed';
  job.closedAt = data.now;
  log(data, actor, `Closed ${job.number}`, job.id);
  if (job.servicePrice?.complimentary) {
    // Nothing is billed, so there is no invoice step: the job is finished.
    job.stage = 'released';
    log(data, actor, `${job.number} closed as a complimentary service, no invoice`, job.id);
  }
  if (outstanding) log(data, actor, `Closed ${job.number} with work outstanding: ${justification}`, job.id);
}
