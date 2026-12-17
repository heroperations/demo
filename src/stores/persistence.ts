import { z } from 'zod';
import { create } from 'zustand';
import type { PersistStorage } from 'zustand/middleware';

import { STAGES } from '../domain/stages';
import type { AppData, Role } from '../domain/types';

export const STORAGE_KEY = 'herops-demo';
export const STORAGE_VERSION = 10;

export interface Persisted {
  data: AppData;
  role: Role;
  employeeId: string;
}

const approval = z.looseObject({ byId: z.string(), at: z.string(), revision: z.number() });

const texts = z.array(z.string());
const analysis = z.looseObject({
  requirements: texts,
  scope: texts,
  known: texts,
  missing: texts,
  assumptions: texts,
  nextSteps: texts,
});
const inspection = z.looseObject({
  lengthFt: z.number(),
  widthFt: z.number(),
  depthFt: z.number(),
  difficulty: z.string(),
  conditions: z.string(),
  equipmentIds: texts,
});
const schedule = z.looseObject({ date: z.string(), startTime: z.string(), truckCount: z.number() });
const dispatch = z.looseObject({
  foremanId: z.string(),
  employeeIds: texts,
  truckIds: texts,
  driverIds: texts,
  equipmentIds: texts,
});

const jobSchema = z.looseObject({
  id: z.string(),
  number: z.string(),
  title: z.string(),
  companyId: z.string(),
  serviceId: z.string(),
  customerId: z.string(),
  stage: z.enum(STAGES),
  address: z.string(),
  analysis: analysis.optional(),
  inspection: inspection.optional(),
  schedule: schedule.optional(),
  dispatch: dispatch.optional(),
  completion: approval.optional(),
  acceptance: approval.optional(),
  revision: z.number(),
  revisions: z.array(z.looseObject({ revision: z.number(), totalCents: z.number() })),
  scope: z.array(z.string()),
  request: z.looseObject({ body: z.string(), missing: z.array(z.string()) }),
  estimate: z
    .looseObject({ totalCents: z.number(), lines: z.array(z.looseObject({ amountCents: z.number() })) })
    .optional(),
  scopeApproval: approval.optional(),
  financialApproval: approval.optional(),
  evidence: z.array(z.looseObject({ id: z.string() })),
  checklist: z.array(z.looseObject({ id: z.string(), done: z.boolean() })),
});

const persistedSchema = z.object({
  role: z.enum(['owner', 'estimator', 'foreman', 'employee', 'accounting']),
  employeeId: z.string(),
  data: z.looseObject({
    now: z.iso.datetime(),
    activeCompanyId: z.string(),
    seq: z.number(),
    weatherRisk: z.boolean(),
    projects: z.array(z.looseObject({ id: z.string(), companyId: z.string() })),
    documents: z.array(z.looseObject({ id: z.string(), projectId: z.string() })),
    blockers: z.array(z.looseObject({ id: z.string(), status: z.enum(['open', 'resolved']) })),
    assignments: z.array(z.looseObject({ id: z.string(), jobId: z.string(), userId: z.string() })),
    communities: z.array(z.looseObject({ id: z.string(), name: z.string() })),
    guidedDemo: z.boolean(),
    findings: z.array(z.looseObject({ id: z.string(), projectId: z.string(), status: z.string() })),
    households: z.array(z.looseObject({ id: z.string(), communityId: z.string(), registered: z.boolean() })),
    workReports: z.array(z.looseObject({ id: z.string(), jobId: z.string(), status: z.string() })),
    subcontractors: z.array(z.looseObject({ id: z.string(), name: z.string(), crewIds: texts })),
    bids: z.array(
      z.looseObject({ id: z.string(), jobId: z.string(), subcontractorId: z.string(), status: z.string() }),
    ),
    jobs: z.array(jobSchema),
    timeEntries: z.array(z.looseObject({ jobId: z.string(), userId: z.string(), clockIn: z.string() })),
    invoices: z.array(
      z.looseObject({
        id: z.string(),
        jobId: z.string(),
        status: z.enum(['draft', 'released']),
        totalCents: z.number(),
        lines: z.array(z.looseObject({ amountCents: z.number() })),
      }),
    ),
    audit: z.array(z.looseObject({ id: z.string(), summary: z.string() })),
  }),
});

interface StorageStatus {
  saveFailed: boolean;
  recovered: boolean;
  /** Saved data came from an older version of the demo and was replaced by the new starting data. */
  updated: boolean;
}

/** Kept outside the persisted store so that reporting a failed save cannot trigger another save. */
export const useStorageStatus = create<StorageStatus>(() => ({ saveFailed: false, recovered: false, updated: false }));

function report(status: Partial<StorageStatus>) {
  const current = useStorageStatus.getState();
  if (Object.entries(status).some(([key, value]) => current[key as keyof StorageStatus] !== value)) {
    useStorageStatus.setState(status);
  }
}

export const safeStorage: PersistStorage<Persisted> = {
  getItem: (name) => {
    let raw: string | null;
    try {
      raw = localStorage.getItem(name);
    } catch {
      report({ saveFailed: true });
      return null;
    }
    if (raw === null) return null;
    try {
      const stored = JSON.parse(raw) as { state: unknown; version: number };
      if (stored.version === STORAGE_VERSION && persistedSchema.safeParse(stored.state).success) {
        return stored as { state: Persisted; version: number };
      }
      if (typeof stored.version === 'number' && stored.version < STORAGE_VERSION) {
        report({ updated: true });
        return null;
      }
    } catch {
      // Malformed JSON falls through to recovery.
    }
    report({ recovered: true });
    return null;
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, JSON.stringify(value));
      report({ saveFailed: false });
    } catch {
      report({ saveFailed: true });
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
    } catch {
      report({ saveFailed: true });
    }
  },
};
