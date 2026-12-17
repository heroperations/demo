import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import {
  COMMUNITIES,
  COMPANIES,
  CUSTOMERS,
  EQUIPMENT,
  MATERIALS,
  PERSONA,
  SERVICES,
  SUPPLIERS,
  TEMPLATES,
  TRUCKS,
  USERS,
} from '../data/catalog';
import { SCENARIO_JOB_ID } from '../data/requests';
import { deliverConstruction } from '../data/scenarios/construction';
import { buildStage, createSeed, deliverScenario } from '../data/seed';
import { simulateCrew } from '../data/simulate';
import { can } from '../domain/permissions';
import type { AppData, Capability, Command, ResidentCommand, Role, Stage } from '../domain/types';
import { viewFor } from '../domain/visibility';
import { advanceClock, apply, applyResident, recordDemoEvent } from '../domain/workflow/apply';

import { type Persisted, safeStorage, STORAGE_KEY, STORAGE_VERSION } from './persistence';

export interface HerOpsState extends Persisted {
  /** Runs a business command as the active demo role. Returns the reason if it was blocked. */
  run: (command: Command) => string | null;
  /** Runs a resident command for a household. Returns the reason if it was blocked. */
  runResident: (command: ResidentCommand) => string | null;
  setRole: (role: Role) => void;
  setEmployee: (employeeId: string) => void;
  advance: (minutes: number) => void;
  setWeatherRisk: (risk: boolean) => void;
  simulateRequest: () => void;
  simulateConstruction: (withAttachments: boolean) => void;
  jumpTo: (stage: Stage) => void;
  reset: () => void;
}

/** The demo person the current role acts as. Only the field role can be switched between people. */
export const actorId = ({ role, employeeId }: Pick<Persisted, 'role' | 'employeeId'>): string =>
  role === 'employee' ? employeeId : PERSONA[role];

/**
 * The data the active role may read. Screens use this instead of the raw store data,
 * so roles without finance access never receive prices, invoices or amounts in the history.
 */
export function useData(): AppData {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  return useMemo(() => viewFor(data, role), [data, role]);
}

/** Whether the active role holds a capability in the given company (default: the active company). */
export function useCan(capability: Capability, companyId?: string): boolean {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  return can(data, role, capability, companyId);
}

export const useActorId = (): string => useHerOpsStore(actorId);

/** True only while another tab's save is being read, so this tab keeps its own view. */
let syncing = false;

/** Reference lists always come from the current build, never from saved state. */
const withCatalog = (data: AppData): AppData => ({
  ...data,
  companies: COMPANIES,
  services: SERVICES,
  communities: COMMUNITIES,
  templates: TEMPLATES,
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
      employeeId: PERSONA.employee,
      run: (command) => {
        const { data } = get();
        const result = apply(data, actorId(get()), command);
        if (!result.ok) return result.reason;
        set({ data: result.data });
        return null;
      },
      runResident: (command) => {
        const result = applyResident(get().data, command);
        if (!result.ok) return result.reason;
        set({ data: result.data });
        return null;
      },
      setRole: (role) => {
        const { data, employeeId } = get();
        // Arriving in the field view, act as someone who is actually on the demonstration job.
        const crew = data.jobs.find((job) => job.id === SCENARIO_JOB_ID)?.dispatch?.employeeIds ?? [];
        const next = role === 'employee' && crew.length > 0 && !crew.includes(employeeId) ? crew[0] : employeeId;
        // Guided demonstration only: moving on as the Foreman fills in the crew who were not operated by hand.
        set({ role, employeeId: next, data: role === 'foreman' ? simulateCrew(data, SCENARIO_JOB_ID) : data });
      },
      setEmployee: (employeeId) => set({ employeeId }),
      advance: (minutes) => set({ data: advanceClock(get().data, minutes) }),
      setWeatherRisk: (weatherRisk) => {
        const { data } = get();
        const summary = weatherRisk ? 'Simulated a weather risk' : 'Cleared the simulated weather risk';
        set({ data: recordDemoEvent({ ...data, weatherRisk }, actorId(get()), summary) });
      },
      simulateConstruction: (withAttachments) =>
        set({ data: { ...deliverConstruction(get().data, withAttachments), guidedDemo: true } }),
      simulateRequest: () => set({ data: { ...deliverScenario(get().data), guidedDemo: true } }),
      jumpTo: (stage) => set({ data: buildStage(stage) }),
      reset: () => set({ data: createSeed(), role: 'owner', employeeId: PERSONA.employee }),
    }),
    {
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: safeStorage,
      partialize: ({ data, role, employeeId }) => ({ data, role, employeeId }),
      merge: (persisted, current) => {
        const saved = persisted as Persisted | undefined;
        if (!saved) return current;
        const data = withCatalog(saved.data);
        if (syncing) return { ...current, data };
        return { ...current, data, role: saved.role, employeeId: saved.employeeId };
      },
    },
  ),
);

// Another tab saved: take its records, so this tab never writes over them with stale ones.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  syncing = true;
  void useHerOpsStore.persist.rehydrate();
  syncing = false;
});
