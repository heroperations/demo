import { computeEstimate } from '../domain/estimate';
import type { Command, Inspection, Stage } from '../domain/types';
import { recommend } from '../domain/weather';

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

/** The steps that take a job from a new request to a released invoice, using real commands. */
export function stepsThrough(jobId: string, plan: Plan, target: Stage): Step[] {
  const { owner, foreman, employee, accounting } = PERSONA;
  const lead = plan.employeeIds[0];
  const estimate = computeEstimate(plan.inspection, EQUIPMENT);
  // Only the guided persona can clock in, so sample jobs led by others stop at dispatch.
  const days = Math.max(1, Math.round(estimate.laborHours / (8 * plan.employeeIds.length)));
  const shifts = Array.from({ length: days }, (_, index): Step[] => [
    ...(index === 0 ? [] : [{ actorId: employee, command: { type: 'clockIn', jobId } as Command, waitMinutes: 960 }]),
    { actorId: employee, command: { type: 'clockOut', jobId }, waitMinutes: 480 },
    ...plan.employeeIds
      .filter((id) => id !== lead)
      .map<Step>((userId) => ({ actorId: foreman, command: { type: 'addCrewTime', jobId, userId, hours: 8 } })),
  ]).flat();
  const stages: [Stage, Step[]][] = [
    ['analyzed', [{ actorId: owner, command: { type: 'analyze', jobId }, waitMinutes: 6 }]],
    [
      'estimated',
      [{ actorId: foreman, command: { type: 'saveInspection', jobId, inspection: plan.inspection }, waitMinutes: 45 }],
    ],
    [
      'owner_review',
      [{ actorId: foreman, command: { type: 'foremanApprove', jobId, comment: 'Quantities match the site.' } }],
    ],
    ['approved', [{ actorId: owner, command: { type: 'ownerApprove', jobId, comment: 'Approved to proceed.' } }]],
    [
      'scheduled',
      [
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
        {
          actorId: owner,
          command: {
            type: 'dispatch',
            jobId,
            foremanId: foreman,
            employeeIds: plan.employeeIds,
            truckIds: plan.truckIds,
            equipmentIds: plan.equipmentIds,
          },
        },
      ],
    ],
    ['in_progress', [{ actorId: employee, command: { type: 'clockIn', jobId }, at: `${plan.date}T13:00:00.000Z` }]],
    [
      'submitted',
      [
        ...shifts,
        { actorId: employee, command: { type: 'updateProgress', jobId, percent: 100, note: 'Grade complete.' } },
        { actorId: employee, command: { type: 'recordLoads', jobId, loads: estimate.loads } },
        { actorId: employee, command: { type: 'submitWork', jobId, note: 'Ready for review.' } },
      ],
    ],
    [
      'completed',
      [{ actorId: owner, command: { type: 'approveCompletion', jobId, comment: 'Scope complete.' }, waitMinutes: 20 }],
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
