import { z } from 'zod';
import { create } from 'zustand';
import type { PersistStorage } from 'zustand/middleware';

import { STAGES } from '../domain/stages';
import type { AppData, Role } from '../domain/types';

export const STORAGE_KEY = 'herops-demo';
export const STORAGE_VERSION = 1;

export interface Persisted {
  data: AppData;
  role: Role;
}

const approval = z.looseObject({ byId: z.string(), at: z.string(), revision: z.number() });

const jobSchema = z.looseObject({
  id: z.string(),
  number: z.string(),
  title: z.string(),
  customerId: z.string(),
  stage: z.enum(STAGES),
  revision: z.number(),
  revisions: z.array(z.looseObject({ revision: z.number(), totalCents: z.number() })),
  scope: z.array(z.string()),
  request: z.looseObject({ body: z.string(), missing: z.array(z.string()) }),
  estimate: z
    .looseObject({ totalCents: z.number(), lines: z.array(z.looseObject({ amountCents: z.number() })) })
    .optional(),
  foremanApproval: approval.optional(),
  ownerApproval: approval.optional(),
  evidence: z.array(z.looseObject({ id: z.string() })),
  progress: z.number(),
  progressNotes: z.array(z.looseObject({ note: z.string() })),
});

const persistedSchema = z.object({
  role: z.enum(['owner', 'foreman', 'employee', 'accounting']),
  data: z.looseObject({
    now: z.iso.datetime(),
    seq: z.number(),
    weatherRisk: z.boolean(),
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
}

/** Kept outside the persisted store so that reporting a failed save cannot trigger another save. */
export const useStorageStatus = create<StorageStatus>(() => ({ saveFailed: false, recovered: false }));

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
