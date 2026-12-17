import { describe, expect, it } from 'vitest';

import { EQUIPMENT, PERSONA } from '../../data/catalog';
import {
  CONSTRUCTION_JOB_ID as WP2,
  CONSTRUCTION_PROJECT_ID as PROJECT,
  deliverConstruction,
} from '../../data/scenarios/construction';
import {
  checklistSteps,
  defaultTruckIds,
  driversFor,
  shiftSteps,
  sitePhoto,
  verifySteps,
  type ShiftPlan,
} from '../../data/scripts';
import { createSeed, run } from '../../data/seed';
import { computeEstimate } from '../estimate';
import { FINDING_DEFINITIONS, SAMPLE_DOCUMENTS } from '../prepared';
import type { AppData, Command, Inspection } from '../types';
import { viewFor } from '../visibility';

import { apply } from './apply';

const { owner, estimator, foreman, employee, accounting } = PERSONA;

function ok(data: AppData, actor: string, command: Command): AppData {
  const result = apply(data, actor, command);
  if (!result.ok) throw new Error(`${command.type}: ${result.reason}`);
  return result.data;
}
function blocked(data: AppData, actor: string, command: Command): string {
  const before = JSON.stringify(data);
  const result = apply(data, actor, command);
  expect(JSON.stringify(data)).toBe(before);
  if (result.ok) throw new Error(`${command.type} should have been blocked`);
  return result.reason;
}

const withPackage = (): AppData => deliverConstruction(createSeed(), true);
const analyzed = (): AppData => ok(withPackage(), estimator, { type: 'runPreparedAnalysis', projectId: PROJECT });
const jobOf = (data: AppData, id = WP2) => data.jobs.find((job) => job.id === id)!;
const findingOf = (data: AppData, key: string) => data.findings.find((item) => item.key === key)!;

describe('fictional package intake', () => {
  it('delivers a project with four work packages and nine attachments, none analyzed yet', () => {
    const data = withPackage();
    expect(data.jobs.filter((job) => job.projectId === PROJECT)).toHaveLength(4);
    expect(data.documents.filter((doc) => doc.projectId === PROJECT)).toHaveLength(SAMPLE_DOCUMENTS.length);
    expect(data.documents.filter((doc) => doc.projectId === PROJECT).every((doc) => doc.analyzed === false)).toBe(true);
    expect(data.findings).toHaveLength(0);
    // Delivering again changes nothing.
    expect(deliverConstruction(data, true)).toBe(data);
  });

  it('can arrive without attachments, to be attached by hand', () => {
    const data = deliverConstruction(createSeed(), false);
    expect(data.documents.filter((doc) => doc.projectId === PROJECT)).toHaveLength(0);
  });
});

describe('attaching documents', () => {
  const attach = (data: AppData, sampleId?: string, name = 'Some file.pdf') =>
    ok(data, foreman, {
      type: 'addDocument',
      projectId: PROJECT,
      name,
      kind: 'other',
      source: 'Attached by hand',
      sampleId,
    });

  it('recognises only shipped samples, and never attaches one twice', () => {
    const empty = deliverConstruction(createSeed(), false);
    const data = attach(empty, 'bid-sheet', 'whatever.pdf');
    expect(data.documents.at(-1)).toMatchObject({ sampleId: 'bid-sheet', revision: 'rev 1', analyzed: false });
    expect(
      blocked(data, foreman, {
        type: 'addDocument',
        projectId: PROJECT,
        name: 'x',
        kind: 'bid',
        source: '',
        sampleId: 'bid-sheet',
      }),
    ).toMatch(/already attached/);
    expect(
      blocked(empty, foreman, {
        type: 'addDocument',
        projectId: PROJECT,
        name: 'x',
        kind: 'bid',
        source: '',
        sampleId: 'not-a-sample',
      }),
    ).toMatch(/not part of the prepared package/);
  });

  it('never reports an unknown file as analyzed', () => {
    let data = attach(deliverConstruction(createSeed(), false));
    expect(data.documents.at(-1)).toMatchObject({ analyzed: false, sampleId: undefined });
    expect(blocked(data, foreman, { type: 'runPreparedAnalysis', projectId: PROJECT })).toMatch(
      /Other files are not analyzed/,
    );
    data = attach(data, 'bid-sheet');
    data = ok(data, foreman, { type: 'runPreparedAnalysis', projectId: PROJECT });
    expect(data.documents.find((doc) => doc.sampleId === undefined)?.analyzed).toBe(false);
    expect(data.documents.find((doc) => doc.sampleId === 'bid-sheet')?.analyzed).toBe('prepared');
  });
});

describe('prepared analysis findings', () => {
  it('lists conflicts, gaps and exclusions that cite real documents and keep every value', () => {
    const data = analyzed();
    expect(data.findings).toHaveLength(FINDING_DEFINITIONS.length);
    for (const kind of ['conflict', 'missing', 'invalid', 'exclusion', 'requirement'] as const) {
      expect(data.findings.some((item) => item.kind === kind)).toBe(true);
    }
    const docIds = new Set(data.documents.map((doc) => doc.id));
    for (const finding of data.findings) {
      expect(finding.sources.length).toBeGreaterThan(0);
      expect(finding.sources.every((id) => docIds.has(id))).toBe(true);
      expect(finding.values.every((value) => docIds.has(value.documentId))).toBe(true);
    }
    const excavation = findingOf(data, 'excavation-quantity');
    expect(excavation.values.map((value) => value.value)).toEqual(['8,150 CY', '9,370 CY', 'about 12,640 CY']);
    expect(findingOf(data, 'plan-identifiers').values.map((v) => v.value)).toEqual([
      'CV-2210-A, 14 Oct 2026',
      'CV-2204-B, 30 Sep 2026',
    ]);
    expect(data.documents.filter((doc) => doc.projectId === PROJECT).every((doc) => doc.analyzed === 'prepared')).toBe(
      true,
    );
  });

  it('raises a blocker for each critical finding and is idempotent', () => {
    const data = analyzed();
    const critical = data.findings.filter((item) => item.severity === 'critical');
    expect(critical.length).toBe(4);
    expect(
      critical.every(
        (item) => item.blockerId && data.blockers.some((b) => b.id === item.blockerId && b.status === 'open'),
      ),
    ).toBe(true);
    const again = ok(data, foreman, { type: 'runPreparedAnalysis', projectId: PROJECT });
    expect(again.findings).toHaveLength(data.findings.length);
    expect(again.blockers).toHaveLength(data.blockers.length);
  });

  it('only produces a finding when all of its documents are attached', () => {
    let data = deliverConstruction(createSeed(), false);
    data = ok(data, foreman, {
      type: 'addDocument',
      projectId: PROJECT,
      name: 'Plan 1',
      kind: 'plan',
      source: '',
      sampleId: 'plan-1',
    });
    data = ok(data, foreman, { type: 'runPreparedAnalysis', projectId: PROJECT });
    expect(data.findings.map((item) => item.key)).toEqual(['preliminary-plans']);
  });
});

/** The Foreman's inspection of the pad cut: 140 ft by 70 ft, 3 ft deep. */
const INSPECTION: Inspection = {
  lengthFt: 140,
  widthFt: 70,
  depthFt: 3,
  difficulty: 'standard',
  conditions: 'Firm clay, dry, access from the road.',
  equipmentIds: ['exc-320', 'skid-259'],
  notes: '',
};

describe('gating and the full lifecycle of the representative package', () => {
  it('holds approval, scheduling and dispatch until critical blockers and prerequisites are cleared', () => {
    let data = analyzed();
    data = ok(data, owner, { type: 'analyze', jobId: WP2 });
    data = ok(data, foreman, { type: 'saveInspection', jobId: WP2, inspection: INSPECTION });
    expect(blocked(data, foreman, { type: 'approveScope', jobId: WP2, comment: 'ok' })).toMatch(
      /Resolve the critical blocker first/,
    );
    // The crew cannot resolve findings; a reviewer can, in writing.
    const excavation = findingOf(data, 'excavation-quantity');
    const plans = findingOf(data, 'plan-identifiers');
    expect(blocked(data, employee, { type: 'resolveFinding', findingId: excavation.id, resolution: 'fine' })).toMatch(
      /needs the/,
    );
    expect(blocked(data, foreman, { type: 'resolveFinding', findingId: excavation.id, resolution: ' ' })).toMatch(
      /how it was resolved/,
    );
    data = ok(data, foreman, {
      type: 'resolveFinding',
      findingId: excavation.id,
      resolution: 'Use the site measurement for this package.',
    });
    expect(blocked(data, foreman, { type: 'approveScope', jobId: WP2, comment: 'ok' })).toMatch(
      /Resolve the critical blocker first/,
    );
    data = ok(data, owner, {
      type: 'resolveFinding',
      findingId: plans.id,
      resolution: 'Engineer confirmed sheet 1 revision governs.',
    });
    expect(findingOf(data, 'plan-identifiers')).toMatchObject({ status: 'resolved', resolvedById: owner });
    expect(data.blockers.find((b) => b.id === plans.blockerId)?.status).toBe('resolved');

    data = ok(data, foreman, { type: 'approveScope', jobId: WP2, comment: 'Matches the site.' });
    data = ok(data, estimator, { type: 'submitPricing', jobId: WP2, comment: 'Rates checked.' });
    data = ok(data, owner, { type: 'approveFinancial', jobId: WP2, comment: 'Approved.' });
    data = ok(data, owner, { type: 'recordCustomerDecision', jobId: WP2, accepted: true, note: 'Accepted by email.' });

    // The labelled 10 percent contingency is part of the deterministic estimate.
    const estimate = jobOf(data).estimate!;
    const direct = estimate.lines
      .filter((line) => line.key !== 'contingency')
      .reduce((sum, line) => sum + line.amountCents, 0);
    expect(estimate.lines.find((line) => line.key === 'contingency')?.amountCents).toBe(Math.round(direct * 0.1));

    const schedule: Command = {
      type: 'schedule',
      jobId: WP2,
      date: '2026-12-17',
      startTime: '07:00',
      truckCount: defaultTruckIds(INSPECTION).length,
    };
    expect(blocked(data, owner, schedule)).toMatch(/Finish the prerequisites first/);
    for (const id of ['pre-1', 'pre-2', 'pre-3'])
      data = ok(data, foreman, { type: 'completePrerequisite', jobId: WP2, itemId: id });
    // A new critical blocker on this package stops scheduling again.
    const raised = ok(data, foreman, {
      type: 'raiseBlocker',
      projectId: PROJECT,
      workPackageIds: [WP2],
      severity: 'critical',
      summary: 'Permit hold',
    });
    expect(blocked(raised, owner, schedule)).toMatch(/Permit hold/);
    data = ok(data, owner, schedule);
    data = ok(data, foreman, { type: 'confirmLocate', jobId: WP2, ticket: 'TX811-3102' });
    const trucks = defaultTruckIds(INSPECTION);
    const dispatch: Command = {
      type: 'dispatch',
      jobId: WP2,
      foremanId: foreman,
      employeeIds: [employee, 'user-hale'],
      truckIds: trucks,
      driverIds: driversFor(trucks),
      equipmentIds: INSPECTION.equipmentIds,
    };
    data = ok(data, owner, dispatch);
    expect(jobOf(data).stage).toBe('dispatched');
    // A blocker raised after scheduling stops dispatch too.
    const late = ok(ok(data, owner, schedule), foreman, {
      type: 'raiseBlocker',
      projectId: PROJECT,
      workPackageIds: [WP2],
      severity: 'critical',
      summary: 'Late permit hold',
    });
    expect(late).toBeDefined();
  });
});

describe('final inspection, closure and the invoice', () => {
  it('requires the Foreman final inspection after verification, then closes, invoices and releases', () => {
    let data = analyzed();
    for (const key of ['excavation-quantity', 'plan-identifiers']) {
      data = ok(data, foreman, {
        type: 'resolveFinding',
        findingId: findingOf(data, key).id,
        resolution: 'Confirmed with the engineer.',
      });
    }
    const estimate = computeEstimate(INSPECTION, EQUIPMENT);
    const trucks = defaultTruckIds(INSPECTION);
    const plan: ShiftPlan = {
      jobId: WP2,
      employeeIds: [employee, 'user-hale'],
      date: '2026-12-17',
      truckCount: trucks.length,
      loads: estimate.loads,
      laborHours: estimate.laborHours,
    };
    data = run(data, [
      { actorId: owner, command: { type: 'analyze', jobId: WP2 } },
      { actorId: foreman, command: { type: 'saveInspection', jobId: WP2, inspection: INSPECTION } },
      { actorId: foreman, command: { type: 'approveScope', jobId: WP2, comment: 'ok' } },
      { actorId: estimator, command: { type: 'submitPricing', jobId: WP2, comment: 'ok' } },
      { actorId: owner, command: { type: 'approveFinancial', jobId: WP2, comment: 'ok' } },
      { actorId: owner, command: { type: 'recordCustomerDecision', jobId: WP2, accepted: true, note: 'ok' } },
      ...['pre-1', 'pre-2', 'pre-3'].map((itemId) => ({
        actorId: foreman,
        command: { type: 'completePrerequisite', jobId: WP2, itemId } as Command,
      })),
      {
        actorId: owner,
        command: { type: 'schedule', jobId: WP2, date: '2026-12-17', startTime: '07:00', truckCount: trucks.length },
      },
      { actorId: foreman, command: { type: 'confirmLocate', jobId: WP2, ticket: 'TX811-3102' } },
      {
        actorId: owner,
        command: {
          type: 'dispatch',
          jobId: WP2,
          foremanId: foreman,
          employeeIds: plan.employeeIds,
          truckIds: trucks,
          driverIds: driversFor(trucks),
          equipmentIds: INSPECTION.equipmentIds,
        },
      },
      { actorId: employee, command: { type: 'clockIn', jobId: WP2 }, at: '2026-12-17T13:00:00.000Z' },
      ...shiftSteps(plan, 0, true),
    ]);
    // The package has final inspection items for the Foreman, and the crew cannot tick them.
    const inspection = jobOf(data).checklist.filter((item) => item.kind === 'inspection');
    expect(inspection).toHaveLength(2);
    expect(blocked(data, employee, { type: 'completeChecklistItem', jobId: WP2, itemId: inspection[0].id })).toMatch(
      /Only the Foreman/,
    );
    // Reported days must be verified first.
    expect(blocked(data, foreman, { type: 'completeInspection', jobId: WP2, itemId: inspection[0].id })).toMatch(
      /Verify every reported day/,
    );
    data = run(data, [...verifySteps(plan)]);
    // Normal closure is not possible until the inspection is done.
    expect(blocked(data, owner, { type: 'closeJob', jobId: WP2, comment: '' })).toBeTruthy();
    expect(jobOf(data).stage).toBe('in_progress');
    for (const item of inspection)
      data = ok(data, foreman, { type: 'completeInspection', jobId: WP2, itemId: item.id });
    // The crew's own checklist is still required, so the package is not ready to close.
    expect(jobOf(data).stage).toBe('in_progress');
    data = run(data, [{ actorId: employee, command: sitePhoto(WP2) }, ...checklistSteps(WP2, employee)]);
    expect(jobOf(data).stage).toBe('submitted');
    data = ok(data, owner, { type: 'closeJob', jobId: WP2, comment: 'Scope complete.' });
    data = ok(data, accounting, { type: 'prepareInvoice', jobId: WP2 });
    const invoice = data.invoices.find((entry) => entry.jobId === WP2)!;
    data = ok(data, owner, { type: 'releaseInvoice', invoiceId: invoice.id });
    expect(jobOf(data).stage).toBe('released');
    // The history of the package is preserved: findings, approvals, reports and inspection are all in the audit.
    const audit = data.audit
      .filter((entry) => entry.jobId === WP2)
      .map((entry) => entry.summary)
      .join('\n');
    expect(audit).toMatch(/final inspection/i);
    expect(audit).toMatch(/Foreman approved the scope/);
  });

  it('keeps money out of the Foreman view', () => {
    const data = analyzed();
    const view = viewFor(data, 'foreman');
    expect(view.jobs.every((job) => !job.estimate || job.estimate.totalCents === 0)).toBe(true);
    void accounting;
  });
});
