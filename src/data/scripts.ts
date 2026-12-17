import { computeEstimate } from '../domain/estimate';
import type { Command, Inspection, Stage } from '../domain/types';
import { recommend, TRIPS_PER_TRUCK_PER_DAY, workDates, workDaysFor } from '../domain/weather';
import { splitQuantity } from '../domain/work';

import { EQUIPMENT, PERSONA } from './catalog';

export interface Step {
  actorId: string;
  command: Command;
  /** Demo minutes that pass before this step. */
  waitMinutes?: number;
  /** Moves the demo clock forward to this moment before the step. */
  at?: string;
}

export interface Plan {
  inspection: Inspection;
  date: string;
  truckIds: string[];
  employeeIds: string[];
  equipmentIds: string[];
}

export const trucks = (...numbers: number[]): string[] => numbers.map((n) => `truck-${n}`);

/** One driver per truck: driver N takes truck N. */
export const driversFor = (truckIds: string[]): string[] => truckIds.map((id) => id.replace('truck', 'driver'));

export interface ShiftPlan {
  jobId: string;
  employeeIds: string[];
  date: string;
  truckCount: number;
  loads: number;
  laborHours: number;
}

/** Who reports what on which work day: each day's loads are shared across the crew, as at dispatch. */
export function reportPlan(plan: ShiftPlan, fromDay = 0): { userId: string; date: string; quantity: number }[] {
  const { employeeIds, truckCount, loads } = plan;
  const dates = workDates(plan.date, workDaysFor(loads, truckCount));
  const perDay = truckCount * TRIPS_PER_TRUCK_PER_DAY;
  return dates
    .slice(fromDay)
    .flatMap((date, index) =>
      splitQuantity(Math.min(perDay, loads - (fromDay + index) * perDay), employeeIds.length).flatMap(
        (quantity, person) => (quantity > 0 ? [{ userId: employeeIds[person], date, quantity }] : []),
      ),
    );
}

/**
 * Shifts of up to eight hours, sized to the estimated labor, on the work days from `fromDay` on. The lead clocks
 * in, photographs the work and clocks out, the Foreman enters the rest of the crew's time, and then each person
 * reports their own share of the day's loads.
 */
export function shiftSteps(plan: ShiftPlan, fromDay = 0, leadClockedIn = false): Step[] {
  const { jobId, employeeIds, truckCount, loads } = plan;
  const [lead, ...others] = employeeIds;
  const dates = workDates(plan.date, workDaysFor(loads, truckCount));
  // Rounded to the half hour, so recorded time lands close to the estimate.
  const hours = Math.min(8, Math.max(1, Math.round((2 * plan.laborHours) / (dates.length * employeeIds.length)) / 2));
  const reports = reportPlan(plan, fromDay);
  return dates.slice(fromDay).flatMap((date, index): Step[] => [
    ...(index === 0 && leadClockedIn
      ? []
      : [{ actorId: lead, command: { type: 'clockIn', jobId } as Command, at: `${date}T13:00:00.000Z` }]),
    { actorId: lead, command: progressPhoto(jobId) },
    {
      actorId: lead,
      command: { type: 'clockOut', jobId },
      at: new Date(Date.parse(`${date}T13:00:00.000Z`) + hours * 3_600_000).toISOString(),
    },
    ...others.map<Step>((userId) => ({
      actorId: PERSONA.foreman,
      command: { type: 'addCrewTime', jobId, userId, hours },
    })),
    ...reports
      .filter((item) => item.date === date)
      .map<Step>((item) => ({
        actorId: item.userId,
        command: { type: 'submitWorkReport', jobId, date, quantity: item.quantity, note: 'Work complete for the day.' },
      })),
  ]);
}

/** The Foreman verifies every report the plan produced. */
export const verifySteps = (plan: ShiftPlan, fromDay = 0): Step[] =>
  reportPlan(plan, fromDay).map((item) => ({
    actorId: PERSONA.foreman,
    command: { type: 'verifyWorkReport', jobId: plan.jobId, userId: item.userId, date: item.date, comment: '' },
  }));

/** The crew works through every checklist item. Evidence items use the photo added just before. */
export const checklistSteps = (jobId: string, actorId: string, ids = ['area', 'grade', 'photo', 'site']): Step[] =>
  ids.map((itemId) => ({ actorId, command: { type: 'completeChecklistItem', jobId, itemId } as Command }));

/** The finished-grade photo a crew adds before handing work over. */
export const sitePhoto = (jobId: string): Command => ({
  type: 'addEvidence',
  jobId,
  label: 'Finished grade',
  image: 'grade',
  category: 'Finished',
});

/** A photo of work under way, taken on each work day. */
const progressPhoto = (jobId: string): Command => ({
  type: 'addEvidence',
  jobId,
  label: 'Excavation in progress',
  image: 'trench',
  category: 'Progress',
});

/** The steps that take a job from a new request to a released invoice, using real commands. */
export function stepsThrough(jobId: string, plan: Plan, target: Stage): Step[] {
  const { owner, estimator, foreman, accounting } = PERSONA;
  const employee = plan.employeeIds[0];
  const estimate = computeEstimate(plan.inspection, EQUIPMENT);
  const shiftPlan: ShiftPlan = {
    jobId,
    employeeIds: plan.employeeIds,
    date: plan.date,
    truckCount: plan.truckIds.length,
    loads: estimate.loads,
    laborHours: estimate.laborHours,
  };
  const stages: [Stage, Step[]][] = [
    ['analyzed', [{ actorId: owner, command: { type: 'analyze', jobId }, waitMinutes: 6 }]],
    [
      'estimated',
      [{ actorId: foreman, command: { type: 'saveInspection', jobId, inspection: plan.inspection }, waitMinutes: 45 }],
    ],
    [
      'pricing',
      [{ actorId: foreman, command: { type: 'approveScope', jobId, comment: 'Quantities match the site.' } }],
    ],
    [
      'owner_review',
      [{ actorId: estimator, command: { type: 'submitPricing', jobId, comment: 'Rates and quantities checked.' } }],
    ],
    ['approved', [{ actorId: owner, command: { type: 'approveFinancial', jobId, comment: 'Approved to proceed.' } }]],
    [
      'scheduled',
      [
        {
          actorId: owner,
          command: { type: 'recordCustomerDecision', jobId, accepted: true, note: 'Accepted by phone.' },
        },
        {
          actorId: owner,
          command: {
            type: 'schedule',
            jobId,
            date: plan.date,
            startTime: '07:00',
            truckCount: plan.truckIds.length,
          },
        },
      ],
    ],
    [
      'dispatched',
      [
        { actorId: foreman, command: { type: 'confirmLocate', jobId, ticket: `TX811-${jobId.slice(4)}` } },
        {
          actorId: owner,
          command: {
            type: 'dispatch',
            jobId,
            foremanId: foreman,
            employeeIds: plan.employeeIds,
            truckIds: plan.truckIds,
            driverIds: driversFor(plan.truckIds),
            equipmentIds: plan.equipmentIds,
          },
        },
      ],
    ],
    ['in_progress', [{ actorId: employee, command: { type: 'clockIn', jobId }, at: `${plan.date}T13:00:00.000Z` }]],
    [
      'submitted',
      [
        ...shiftSteps(shiftPlan, 0, true),
        ...verifySteps(shiftPlan),
        { actorId: employee, command: sitePhoto(jobId) },
        ...checklistSteps(jobId, employee),
      ],
    ],
    [
      'completed',
      [{ actorId: owner, command: { type: 'closeJob', jobId, comment: 'Scope complete.' }, waitMinutes: 20 }],
    ],
    ['invoiced', [{ actorId: accounting, command: { type: 'prepareInvoice', jobId }, waitMinutes: 15 }]],
    ['released', []],
  ];
  const end = stages.findIndex(([stage]) => stage === target);
  return stages.slice(0, end + 1).flatMap(([, steps]) => steps);
}

export const defaultTruckIds = (inspection: Inspection, risk = false): string[] =>
  trucks(
    ...Array.from({ length: recommend(computeEstimate(inspection, EQUIPMENT), risk).truckCount }, (_, i) => i + 1),
  );
