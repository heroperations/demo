import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { CUSTOMERS, EQUIPMENT, MATERIALS, PERSONA, SUPPLIERS, TRUCKS, USERS } from '../data/catalog';
import { buildStage, createSeed, deliverScenario } from '../data/seed';
import type { AppData, Command, Role, Stage } from '../domain/types';
import { advanceClock, apply, recordDemoEvent } from '../domain/workflow/apply';

import { type Persisted, safeStorage, STORAGE_KEY, STORAGE_VERSION } from './persistence';

export interface HerOpsState extends Persisted {
  /** Runs a business command as the active demo role. Returns the reason if it was blocked. */
  run: (command: Command) => string | null;
  setRole: (role: Role) => void;
  advance: (minutes: number) => void;
  setWeatherRisk: (risk: boolean) => void;
  simulateRequest: () => void;
  jumpTo: (stage: Stage) => void;
  reset: () => void;
}

/** Reference lists always come from the current build, never from saved state. */
const withCatalog = (data: AppData): AppData => ({
  ...data,
  users: USERS,
  customers: CUSTOMERS,
  trucks: TRUCKS,
  equipment: EQUIPMENT,
  suppliers: SUPPLIERS,
  materials: MATERIALS,
});

export const useHerOpsStore = create<HerOpsState>()(
  persist(
    (set, get) => ({
      data: createSeed(),
      role: 'owner',
      run: (command) => {
        const { data, role } = get();
        const result = apply(data, PERSONA[role], command);
        if (!result.ok) return result.reason;
        set({ data: result.data });
        return null;
      },
      setRole: (role) => set({ role }),
      advance: (minutes) => set({ data: advanceClock(get().data, minutes) }),
      setWeatherRisk: (weatherRisk) => {
        const { data, role } = get();
        const summary = weatherRisk ? 'Simulated a weather risk' : 'Cleared the simulated weather risk';
        set({ data: recordDemoEvent({ ...data, weatherRisk }, PERSONA[role], summary) });
      },
      simulateRequest: () => set({ data: deliverScenario(get().data) }),
      jumpTo: (stage) => set({ data: buildStage(stage) }),
      reset: () => set({ data: createSeed(), role: 'owner' }),
    }),
    {
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: safeStorage,
      partialize: ({ data, role }) => ({ data, role }),
      merge: (persisted, current) => {
        const saved = persisted as Persisted | undefined;
        return saved ? { ...current, role: saved.role, data: withCatalog(saved.data) } : current;
      },
    },
  ),
);
