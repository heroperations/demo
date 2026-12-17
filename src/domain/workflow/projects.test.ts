import { describe, expect, it } from 'vitest';

import { PERSONA } from '../../data/catalog';
import { SCENARIO_JOB_ID as ID } from '../../data/requests';
import { buildStage, createSeed } from '../../data/seed';
import type { AppData, Command } from '../types';

import { apply } from './apply';

const { owner, estimator, foreman, employee, accounting } = PERSONA;

function ok(data: AppData, actor: string, command: Command): AppData {
  const result = apply(data, actor, command);
  if (!result.ok) throw new Error(result.reason);
  return result.data;
}

function blocked(data: AppData, actor: string, command: Command): string {
  const before = JSON.stringify(data);
  const result = apply(data, actor, command);
  expect(JSON.stringify(data)).toBe(before);
  if (result.ok) throw new Error(`${command.type} should have been blocked`);
  return result.reason;
}

/** The scenario job as a work package of a made-up project, ready to be priced. */
function inProject(stage: 'estimated' | 'owner_review'): AppData {
  const data = buildStage(stage);
  data.projects.push({
    id: 'proj-t',
    companyId: data.activeCompanyId,
    serviceId: data.jobs.find((job) => job.id === ID)!.serviceId,
    name: 'Test project',
    status: 'active',
  });
  data.jobs.find((job) => job.id === ID)!.projectId = 'proj-t';
  return data;
}

const blocker = (summary = 'Soil report missing'): Command => ({
  type: 'raiseBlocker',
  projectId: 'proj-t',
  workPackageIds: [ID],
  severity: 'critical',
  summary,
});

describe('projects, documents and blockers', () => {
  it('seeds a sample project with two work packages, documents and an open critical blocker', () => {
    const data = createSeed();
    expect(data.projects).toHaveLength(1);
    expect(data.jobs.filter((job) => job.projectId === data.projects[0].id)).toHaveLength(2);
    expect(data.documents.every((doc) => doc.analyzed === false)).toBe(true);
    expect(data.blockers.filter((item) => item.status === 'open' && item.severity === 'critical')).toHaveLength(1);
  });

  it('stops scope approval while a critical blocker is open, then lets it through once resolved', () => {
    let data = ok(inProject('estimated'), foreman, blocker());
    expect(blocked(data, foreman, { type: 'approveScope', jobId: ID, comment: '' })).toMatch(/Soil report missing/);
    const id = data.blockers.at(-1)!.id;
    expect(blocked(data, owner, { type: 'resolveBlocker', blockerId: id, resolution: '' })).toBeTruthy();
    data = ok(data, estimator, { type: 'resolveBlocker', blockerId: id, resolution: 'Report received' });
    data = ok(data, foreman, { type: 'approveScope', jobId: ID, comment: '' });
    expect(data.jobs.find((job) => job.id === ID)?.stage).toBe('pricing');
  });

  it('stops financial approval while a critical blocker is open', () => {
    const data = ok(inProject('owner_review'), owner, blocker());
    expect(blocked(data, owner, { type: 'approveFinancial', jobId: ID, comment: '' })).toMatch(/critical blocker/);
  });

  it('does not stop approval for a warning', () => {
    let data = inProject('estimated');
    data = ok(data, foreman, { ...blocker(), severity: 'warning' } as Command);
    const next = ok(data, foreman, { type: 'approveScope', jobId: ID, comment: '' });
    expect(next.jobs.find((job) => job.id === ID)?.stage).toBe('pricing');
  });

  it('only accepts blockers for real work packages of the project', () => {
    const data = inProject('estimated');
    expect(blocked(data, foreman, { ...blocker(), workPackageIds: ['job-nope'] } as Command)).toMatch(/belong/);
    expect(blocked(data, foreman, { ...blocker(), workPackageIds: [] } as Command)).toMatch(/Choose/);
    expect(blocked(data, foreman, { ...blocker(), projectId: 'nope' } as Command)).toMatch(/does not exist/);
    expect(blocked(data, foreman, blocker(' '))).toMatch(/what is blocking/);
  });

  it('records document metadata only, for office roles', () => {
    const data = inProject('estimated');
    const add: Command = {
      type: 'addDocument',
      projectId: 'proj-t',
      jobId: ID,
      name: 'Site plan (sample)',
      kind: 'plan',
      source: 'Customer email',
    };
    for (const actor of [employee, accounting]) expect(blocked(data, actor, add)).toMatch(/needs the/);
    const done = ok(data, estimator, add);
    expect(done.documents).toHaveLength(data.documents.length + 1);
    const added = done.documents.at(-1)!;
    expect(added).toMatchObject({ analyzed: false, jobId: ID, kind: 'plan' });
    expect(Object.keys(added)).not.toContain('content');
  });
});
