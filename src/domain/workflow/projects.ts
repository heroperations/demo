import type { AppData, Command, Project, User } from '../types';

import { ensure, log, nextId, requireText } from './context';

type Of<T extends Command['type']> = Extract<Command, { type: T }>;

function findProject(data: AppData, projectId: string): Project {
  const project = data.projects.find((item) => item.id === projectId);
  ensure(project, 'That project does not exist.');
  return project;
}

const KINDS = ['plan', 'bid', 'specification', 'permit', 'photo', 'other'];

/** Records that a document exists for a project. The file itself is not stored or read. */
export function addDocument(data: AppData, actor: User, command: Of<'addDocument'>): void {
  const project = findProject(data, command.projectId);
  ensure(KINDS.includes(command.kind), 'Choose what kind of document this is.');
  if (command.jobId) {
    const job = data.jobs.find((item) => item.id === command.jobId);
    ensure(job?.projectId === project.id, 'That work package is not part of this project.');
  }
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
  });
  log(data, actor, `Recorded document "${name}" on ${project.name}`);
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
  log(data, actor, `Resolved a blocker: ${blocker.summary}. ${resolution}`);
}
