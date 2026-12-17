import { FINDING_DEFINITIONS, PREPARED_LABEL, sampleById } from '../prepared';
import type { AppData, Command, Project, User } from '../types';

import { ensure, log, nextId, requireText } from './context';

type Of<T extends Command['type']> = Extract<Command, { type: T }>;

function findProject(data: AppData, projectId: string): Project {
  const project = data.projects.find((item) => item.id === projectId);
  ensure(project, 'That project does not exist.');
  return project;
}

const KINDS = ['plan', 'bid', 'specification', 'permit', 'photo', 'other'];

/**
 * Records that a document exists for a project. The file itself is not stored or read. A document is marked
 * "prepared" only through runPreparedAnalysis, and only when it matched a shipped fictional sample.
 */
export function addDocument(data: AppData, actor: User, command: Of<'addDocument'>): void {
  const project = findProject(data, command.projectId);
  ensure(KINDS.includes(command.kind), 'Choose what kind of document this is.');
  if (command.jobId) {
    const job = data.jobs.find((item) => item.id === command.jobId);
    ensure(job?.projectId === project.id, 'That work package is not part of this project.');
  }
  const sample = command.sampleId ? sampleById(command.sampleId) : undefined;
  ensure(!command.sampleId || sample, 'That sample document is not part of the prepared package.');
  ensure(
    !sample || !data.documents.some((item) => item.projectId === project.id && item.sampleId === sample.id),
    `"${sample?.name}" is already attached to this project.`,
  );
  const name = requireText(command.name, 'a document name');
  data.documents.push({
    id: nextId(data, 'doc'),
    projectId: project.id,
    jobId: command.jobId,
    name,
    kind: command.kind,
    source: command.source.trim() || 'Added by hand',
    addedById: actor.id,
    addedAt: data.now,
    analyzed: false,
    revision: sample?.revision,
    fileName: command.fileName?.trim() || undefined,
    sampleId: sample?.id,
  });
  log(data, actor, `Recorded document "${name}" on ${project.name}`);
}

/** Work packages of a project in listing order, so a finding can name package 1 to 4. */
const packagesOf = (data: AppData, projectId: string) =>
  data.jobs.filter((job) => job.projectId === projectId).sort((a, b) => a.number.localeCompare(b.number));

/**
 * Loads the prepared analysis for the shipped sample documents attached to the project. It is simulated:
 * nothing is read from a file. Documents that are not shipped samples stay "not analyzed".
 */
export function runPreparedAnalysis(data: AppData, actor: User, command: Of<'runPreparedAnalysis'>): void {
  const project = findProject(data, command.projectId);
  const samples = data.documents.filter((item) => item.projectId === project.id && item.sampleId);
  ensure(samples.length > 0, 'Attach a document from the sample package first. Other files are not analyzed.');
  for (const doc of samples) doc.analyzed = 'prepared';
  const attached = new Set(samples.map((item) => item.sampleId!));
  const packages = packagesOf(data, project.id);
  let added = 0;
  for (const def of FINDING_DEFINITIONS) {
    if (!def.requires.every((id) => attached.has(id))) continue;
    if (data.findings.some((item) => item.projectId === project.id && item.key === def.key)) continue;
    const docOf = (sampleId: string) => samples.find((item) => item.sampleId === sampleId)!.id;
    const finding = {
      id: nextId(data, 'fnd'),
      projectId: project.id,
      key: def.key,
      kind: def.kind,
      severity: def.severity,
      summary: def.summary,
      sources: def.requires.map(docOf),
      values: (def.values ?? []).map((value) => ({ ...value, documentId: docOf(value.documentId) })),
      status: def.severity === 'info' ? ('resolved' as const) : ('open' as const),
      resolution: def.severity === 'info' ? 'Noted. No decision needed.' : undefined,
    };
    const affected = def.affects.flatMap((n) => (packages[n - 1] ? [packages[n - 1].id] : []));
    if (def.severity === 'critical' && affected.length > 0) {
      const blockerId = nextId(data, 'blk');
      data.blockers.push({
        id: blockerId,
        projectId: project.id,
        workPackageIds: affected,
        severity: 'critical',
        status: 'open',
        summary: def.summary,
        raisedById: actor.id,
        raisedAt: data.now,
        findingId: finding.id,
      });
      Object.assign(finding, { blockerId });
    }
    data.findings.push(finding);
    added += 1;
  }
  log(data, actor, `${PREPARED_LABEL}: ${added} findings added to ${project.name}`);
}

/** A reviewer settles a finding in writing. A linked blocker is resolved with it. */
export function resolveFinding(data: AppData, actor: User, command: Of<'resolveFinding'>): void {
  const finding = data.findings.find((item) => item.id === command.findingId);
  ensure(finding, 'That finding does not exist.');
  ensure(finding.status === 'open', 'That finding is already resolved.');
  const resolution = requireText(command.resolution, 'how it was resolved');
  Object.assign(finding, { status: 'resolved', resolution, resolvedById: actor.id, resolvedAt: data.now });
  const blocker = data.blockers.find((item) => item.id === finding.blockerId);
  if (blocker && blocker.status === 'open') {
    Object.assign(blocker, { status: 'resolved', resolution, resolvedById: actor.id, resolvedAt: data.now });
  }
  log(data, actor, `Resolved finding: ${finding.summary}. ${resolution}`);
}

/** Marks one operational prerequisite of a work package as done. */
export function completePrerequisite(data: AppData, actor: User, command: Of<'completePrerequisite'>): void {
  const job = data.jobs.find((item) => item.id === command.jobId);
  ensure(job, 'That work package does not exist.');
  const item = job.prerequisites?.find((entry) => entry.id === command.itemId);
  ensure(item, 'That prerequisite does not exist.');
  ensure(!item.done, `"${item.label}" is already done.`);
  Object.assign(item, { done: true, doneById: actor.id, doneAt: data.now });
  log(data, actor, `${job.number}: prerequisite done, ${item.label}`, job.id);
}

export function raiseBlocker(data: AppData, actor: User, command: Of<'raiseBlocker'>): void {
  const project = findProject(data, command.projectId);
  ensure(command.severity === 'critical' || command.severity === 'warning', 'Choose a severity.');
  ensure(command.workPackageIds.length > 0, 'Choose the work packages this affects.');
  ensure(
    command.workPackageIds.every((id) => data.jobs.some((job) => job.id === id && job.projectId === project.id)),
    'Every affected work package must belong to this project.',
  );
  const summary = requireText(command.summary, 'what is blocking the work');
  data.blockers.push({
    id: nextId(data, 'blk'),
    projectId: project.id,
    workPackageIds: [...new Set(command.workPackageIds)],
    severity: command.severity,
    status: 'open',
    summary,
    raisedById: actor.id,
    raisedAt: data.now,
  });
  log(data, actor, `Raised a ${command.severity} blocker on ${project.name}: ${summary}`);
}

export function resolveBlocker(data: AppData, actor: User, command: Of<'resolveBlocker'>): void {
  const blocker = data.blockers.find((item) => item.id === command.blockerId);
  ensure(blocker, 'That blocker does not exist.');
  ensure(blocker.status === 'open', 'That blocker is already resolved.');
  const resolution = requireText(command.resolution, 'how it was resolved');
  Object.assign(blocker, { status: 'resolved', resolution, resolvedById: actor.id, resolvedAt: data.now });
  const finding = data.findings.find((item) => item.id === blocker.findingId);
  if (finding && finding.status === 'open') {
    Object.assign(finding, { status: 'resolved', resolution, resolvedById: actor.id, resolvedAt: data.now });
  }
  log(data, actor, `Resolved a blocker: ${blocker.summary}. ${resolution}`);
}
