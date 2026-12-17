import { computeEstimate, validateDimensions } from '../estimate';
import { money } from '../format';
import { can } from '../permissions';
import { EROSION_LINE, missingCoreLines, unpricedLines } from '../scope';
import { stageIndex } from '../stages';
import type { AppData, Command, Inspection, Job, User } from '../types';

import { analysisFor } from './analysis';
import { ensure, findJob, log, requireNoBlockers, requireStage, requireText } from './context';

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

/**
 * A material change produces a new revision and withdraws the approvals that depended on it and the schedule.
 * A change that only moves the price keeps the Foreman's scope approval and returns the job to pricing.
 */
function reviseEstimate(data: AppData, job: Job, actor: User, reason: string, priceOnly = false): void {
  if (job.inspection) {
    // A priced line that was removed from the scope is no longer charged.
    job.extras = job.extras?.filter((item) => job.scope.includes(item.line));
    const erosion = job.scope.includes(EROSION_LINE);
    job.estimate = computeEstimate(job.inspection, data.equipment, job.extras, erosion);
  }
  const hadApproval = Boolean(job.scopeApproval || job.pricingApproval || job.financialApproval || job.schedule);
  const keepScope = priceOnly && job.scopeApproval;
  job.revision += 1;
  job.scopeApproval = keepScope ? { ...keepScope, revision: job.revision } : undefined;
  job.pricingApproval = undefined;
  job.financialApproval = undefined;
  job.acceptance = undefined;
  job.schedule = undefined;
  job.returnNote = undefined;
  job.stage = keepScope ? 'pricing' : job.estimate ? 'estimated' : 'analyzed';
  if (job.estimate) {
    job.revisions.push({
      revision: job.revision,
      totalCents: job.estimate.totalCents,
      at: data.now,
      byId: actor.id,
      reason,
    });
    log(data, actor, `Estimate revision ${job.revision}: ${money(job.estimate.totalCents)} (${reason})`, job.id, true);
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

export function approveScope(data: AppData, actor: User, command: Of<'approveScope'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'estimated');
  ensure(job.estimate, 'Record the site inspection before approving the scope.');
  requireNoBlockers(data, job);
  job.scopeApproval = { byId: actor.id, at: data.now, revision: job.revision, comment: command.comment.trim() };
  job.stage = 'pricing';
  log(data, actor, `Foreman approved the scope of revision ${job.revision} of ${job.number}`, job.id);
}

export function submitPricing(data: AppData, actor: User, command: Of<'submitPricing'>): void {
  const job = findJob(data, command.jobId);
  ensure(job.scopeApproval?.revision === job.revision, 'The Foreman must approve the scope first.');
  requireStage(job, 'pricing');
  const unpriced = unpricedLines(job);
  ensure(unpriced.length === 0, `Price or remove the added scope first: ${unpriced.join('; ')}`);
  job.pricingApproval = { byId: actor.id, at: data.now, revision: job.revision, comment: command.comment.trim() };
  job.stage = 'owner_review';
  log(data, actor, `Estimator submitted the price of revision ${job.revision} of ${job.number}`, job.id);
}

export function approveFinancial(data: AppData, actor: User, command: Of<'approveFinancial'>): void {
  const job = findJob(data, command.jobId);
  ensure(job.scopeApproval?.revision === job.revision, 'The Foreman must approve the scope first.');
  ensure(job.pricingApproval?.revision === job.revision, 'The Estimator must submit the price first.');
  requireStage(job, 'owner_review');
  requireNoBlockers(data, job);
  job.financialApproval = { byId: actor.id, at: data.now, revision: job.revision, comment: command.comment.trim() };
  job.stage = 'approved';
  log(data, actor, `Financial approval given for revision ${job.revision} of ${job.number}`, job.id);
}

/** The customer accepts the approved price, or declines it and sends it back to pricing. */
export function recordCustomerDecision(data: AppData, actor: User, command: Of<'recordCustomerDecision'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'approved');
  if (command.accepted) {
    job.acceptance = { byId: actor.id, at: data.now, revision: job.revision, comment: command.note.trim() };
    log(data, actor, `Recorded the customer's acceptance of revision ${job.revision} (simulated)`, job.id);
    return;
  }
  job.returnNote = `Customer declined: ${requireText(command.note, 'why the customer declined')}`;
  job.pricingApproval = undefined;
  job.financialApproval = undefined;
  job.acceptance = undefined;
  job.stage = 'pricing';
  log(data, actor, `${job.number}: ${job.returnNote}`, job.id);
}

/**
 * Whoever approves scope returns it to planning and every approval is withdrawn.
 * Anyone else, such as the Estimator or the owner, returns it to pricing and the scope approval stands.
 */
export function returnForRevision(data: AppData, actor: User, command: Of<'returnForRevision'>): void {
  const job = findJob(data, command.jobId);
  const scopeReturn = can(data, actor.role, 'act.scopeApprove', job.companyId);
  requireStage(job, ...(scopeReturn ? (['estimated'] as const) : (['pricing', 'owner_review'] as const)));
  job.returnNote = requireText(command.comment, 'what needs to change');
  job.pricingApproval = undefined;
  job.financialApproval = undefined;
  job.acceptance = undefined;
  if (scopeReturn) {
    job.scopeApproval = undefined;
    job.stage = 'analyzed';
  } else {
    job.stage = 'pricing';
  }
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
  job.scopeApproval = undefined;
  job.pricingApproval = undefined;
  job.financialApproval = undefined;
  job.acceptance = undefined;
  job.schedule = undefined;
  job.dispatch = undefined;
  data.assignments = data.assignments.filter((item) => item.jobId !== job.id);
  job.stage = 'analyzed';
  log(data, actor, `Opened a revision of ${job.number} and released its crew: ${job.returnNote}`, job.id);
}

export function priceScopeLine(data: AppData, actor: User, command: Of<'priceScopeLine'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'pricing', 'owner_review', 'approved', 'scheduled');
  ensure(unpricedLines(job).includes(command.line), 'That scope line already has a price.');
  ensure(
    Number.isInteger(command.amountCents) && command.amountCents >= 0 && command.amountCents <= 100_000_000,
    'Enter a price of zero or more.',
  );
  job.extras = [...(job.extras ?? []), { line: command.line, amountCents: command.amountCents }];
  log(
    data,
    actor,
    `Priced added scope on ${job.number}: ${command.line} (${money(command.amountCents)})`,
    job.id,
    true,
  );
  if (job.inspection) reviseEstimate(data, job, actor, 'Added scope was priced', true);
}

export function confirmLocate(data: AppData, actor: User, command: Of<'confirmLocate'>): void {
  const job = findJob(data, command.jobId);
  requireStage(job, 'analyzed', 'estimated', 'pricing', 'owner_review', 'approved', 'scheduled');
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
