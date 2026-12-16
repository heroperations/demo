import { computeEstimate, validateDimensions } from '../estimate';
import { money } from '../format';
import { EROSION_LINE, missingCoreLines, unpricedLines } from '../scope';
import { stageIndex } from '../stages';
import type { AppData, Command, Inspection, Job, User } from '../types';

import { analysisFor } from './analysis';
import { ensure, findJob, log, requireStage, requireText } from './context';

type Of<T extends Command['type']> = Extract<Command, { type: T }>;

const EDITABLE_UNTIL = stageIndex('scheduled');

function requireEditable(job: Job): void {
  ensure(
    stageIndex(job.stage) <= EDITABLE_UNTIL,
    job.stage === 'dispatched'
      ? `${job.number} is dispatched. The Owner must open a revision before anyone clocks in.`
      : `${job.number} is past dispatch, so its scope and estimate are locked.`,
  );
}

/** A material change produces a new revision and withdraws every approval and the schedule. */
function reviseEstimate(data: AppData, job: Job, actor: User, reason: string): void {
  if (job.inspection) {
    // A priced line that was removed from the scope is no longer charged.
    job.extras = job.extras?.filter((item) => job.scope.includes(item.line));
    const erosion = job.scope.includes(EROSION_LINE);
    job.estimate = computeEstimate(job.inspection, data.equipment, job.extras, erosion);
  }
  const hadApproval = Boolean(job.foremanApproval || job.ownerApproval || job.schedule);
  job.revision += 1;
  job.foremanApproval = undefined;
  job.ownerApproval = undefined;
  job.acceptance = undefined;
  job.schedule = undefined;
  job.returnNote = undefined;
  job.stage = job.estimate ? 'estimated' : 'analyzed';
  if (job.estimate) {
    job.revisions.push({
      revision: job.revision,
      totalCents: job.estimate.totalCents,
      at: data.now,
      byId: actor.id,
      reason,
    });
    log(data, actor, `Estimate revision ${job.revision}: ${money(job.estimate.totalCents)} (${reason})`, job.id);
  }
  if (hadApproval) log(data, actor, `Earlier approvals withdrawn because ${reason.toLowerCase()}`, job.id);
}

export function analyze(data: AppData, actor: User, command: Of<'analyze'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'received');
  job.analysis = analysisFor(job);
  job.scope = [...job.analysis.scope];
  job.stage = 'analyzed';
  log(data, actor, `Ran simulated request analysis for ${job.number}`, job.id);
}

export function updateScope(data: AppData, actor: User, command: Of<'updateScope'>): void {
  const job = findJob(data, command.jobId);
  ensure(job.analysis, 'Analyze the request before editing its scope.');
  requireEditable(job);
  const scope = command.scope.map((line) => line.trim()).filter(Boolean);
  ensure(scope.length > 0, 'The scope needs at least one line.');
  if (scope.join('\n') === job.scope.join('\n')) return;
  const dropped = missingCoreLines(job, scope);
  ensure(
    dropped.length === 0,
    `"${dropped[0]}" is part of the price and cannot be removed or reworded. Change the measurements instead.`,
  );
  job.scope = scope;
  log(data, actor, `Edited the scope of ${job.number}`, job.id);
  if (job.inspection) reviseEstimate(data, job, actor, 'The scope changed');
}

const materialKey = (inspection: Inspection) =>
  JSON.stringify([
    inspection.lengthFt,
    inspection.widthFt,
    inspection.depthFt,
    inspection.difficulty,
    inspection.conditions.trim(),
    [...inspection.equipmentIds].sort(),
  ]);

export function saveInspection(data: AppData, actor: User, command: Of<'saveInspection'>): void {
  const job = findJob(data, command.jobId);
  ensure(job.analysis, 'Analyze the request before recording an inspection.');
  requireEditable(job);
  const inspection = command.inspection;
  const invalid = validateDimensions(inspection);
  ensure(!invalid, invalid ?? '');
  requireText(inspection.conditions, 'the site conditions');
  ensure(inspection.equipmentIds.length > 0, 'Select at least one piece of equipment.');
  ensure(
    inspection.equipmentIds.every((id) => data.equipment.some((item) => item.id === id)),
    'Selected equipment is not in the fleet.',
  );

  const changed = !job.inspection || materialKey(job.inspection) !== materialKey(inspection);
  job.inspection = { ...inspection, equipmentIds: [...inspection.equipmentIds] };
  log(data, actor, `Recorded site inspection for ${job.number}`, job.id);
  // A returned job must produce a fresh revision even when nothing material changed.
  if (changed || job.stage === 'analyzed') {
    reviseEstimate(data, job, actor, job.revision === 0 ? 'First estimate' : 'The inspection changed');
  }
}

export function foremanApprove(data: AppData, actor: User, command: Of<'foremanApprove'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'estimated');
  ensure(job.estimate, 'There is no estimate to approve.');
  const unpriced = unpricedLines(job);
  ensure(unpriced.length === 0, `Price or remove the added scope first: ${unpriced.join('; ')}`);
  job.foremanApproval = { byId: actor.id, at: data.now, revision: job.revision, comment: command.comment.trim() };
  job.stage = 'owner_review';
  log(data, actor, `Foreman approved revision ${job.revision} of ${job.number}`, job.id);
}

export function ownerApprove(data: AppData, actor: User, command: Of<'ownerApprove'>): void {
  const job = findJob(data, command.jobId);
  ensure(
    job.foremanApproval?.revision === job.revision,
    'The Foreman must approve the current estimate revision first.',
  );
  requireStage(job, 'owner_review');
  job.ownerApproval = { byId: actor.id, at: data.now, revision: job.revision, comment: command.comment.trim() };
  job.stage = 'approved';
  log(data, actor, `Owner approved revision ${job.revision} of ${job.number}`, job.id);
}

/** The customer accepts the approved price, or declines it and sends it back for revision. */
export function recordCustomerDecision(data: AppData, actor: User, command: Of<'recordCustomerDecision'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'approved');
  if (command.accepted) {
    job.acceptance = { byId: actor.id, at: data.now, revision: job.revision, comment: command.note.trim() };
    log(data, actor, `Recorded the customer's acceptance of revision ${job.revision} (simulated)`, job.id);
    return;
  }
  job.returnNote = `Customer declined: ${requireText(command.note, 'why the customer declined')}`;
  job.foremanApproval = undefined;
  job.ownerApproval = undefined;
  job.acceptance = undefined;
  job.stage = 'analyzed';
  log(data, actor, `${job.number}: ${job.returnNote}`, job.id);
}

export function returnForRevision(data: AppData, actor: User, command: Of<'returnForRevision'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, actor.role === 'foreman' ? 'estimated' : 'owner_review');
  job.returnNote = requireText(command.comment, 'what needs to change');
  job.foremanApproval = undefined;
  job.ownerApproval = undefined;
  job.acceptance = undefined;
  job.stage = 'analyzed';
  log(data, actor, `Returned ${job.number} for revision: ${job.returnNote}`, job.id);
}

export function openRevision(data: AppData, actor: User, command: Of<'openRevision'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'dispatched');
  ensure(
    !data.timeEntries.some((entry) => entry.jobId === job.id),
    'Work has started, so this job can no longer be revised.',
  );
  job.returnNote = requireText(command.reason, 'the reason for the revision');
  job.foremanApproval = undefined;
  job.ownerApproval = undefined;
  job.acceptance = undefined;
  job.schedule = undefined;
  job.dispatch = undefined;
  job.stage = 'analyzed';
  log(data, actor, `Opened a revision of ${job.number} and released its crew: ${job.returnNote}`, job.id);
}

export function priceScopeLine(data: AppData, actor: User, command: Of<'priceScopeLine'>): void {
  const job = findJob(data, command.jobId);
  requireEditable(job);
  ensure(unpricedLines(job).includes(command.line), 'That scope line already has a price.');
  ensure(
    Number.isInteger(command.amountCents) && command.amountCents >= 0 && command.amountCents <= 100_000_000,
    'Enter a price of zero or more.',
  );
  job.extras = [...(job.extras ?? []), { line: command.line, amountCents: command.amountCents }];
  log(data, actor, `Priced added scope on ${job.number}: ${command.line} (${money(command.amountCents)})`, job.id);
  if (job.inspection) reviseEstimate(data, job, actor, 'Added scope was priced');
}

export function confirmLocate(data: AppData, actor: User, command: Of<'confirmLocate'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'analyzed', 'estimated', 'owner_review', 'approved', 'scheduled');
  const ticket = requireText(command.ticket, 'the locate ticket number');
  job.locate = { ticket, byId: actor.id, at: data.now };
  log(data, actor, `Confirmed utility locate ${ticket} for ${job.number}`, job.id);
}

export function approveReply(data: AppData, actor: User, command: Of<'approveReply'>): void {
  const job = findJob(data, command.jobId);
  ensure(job.analysis, 'Analyze the request before replying to it.');
  ensure(!job.reply, 'A reply has already been approved for this request.');
  job.reply = { text: requireText(command.text, 'the reply'), byId: actor.id, at: data.now };
  log(data, actor, `Approved a clarification reply for ${job.number} (simulated, nothing was sent)`, job.id);
}
