import { unlinkedEvidence } from '../domain/checklist';
import type { AppData, Command, Job } from '../domain/types';
import { assignmentsOf, currentReport, dailyLoadLimit } from '../domain/work';
import { advanceClock, apply } from '../domain/workflow/apply';

import { SCENARIO_JOB_ID } from './requests';
import { checklistSteps, sitePhoto, type Step } from './scripts';

/** A stable number for a person and day, so the same demonstration always plays out the same way. */
function spread(...parts: string[]): number {
  let hash = 7;
  for (const char of parts.join('|')) hash = (hash * 31 + char.charCodeAt(0)) % 100_003;
  return hash;
}

/** Runs one person's steps as a unit. If any step is refused, none of them are kept. */
function tryGroup(data: AppData, steps: Step[]): AppData {
  let current = data;
  for (const step of steps) {
    const moved =
      step.at && step.at > current.now ? advanceClock(current, minutesBetween(current.now, step.at)) : current;
    const result = apply(moved, step.actorId, step.command);
    if (!result.ok) return data;
    current = result.data;
  }
  return current;
}

const minutesBetween = (from: string, to: string): number => Math.ceil((Date.parse(to) - Date.parse(from)) / 60_000);

/** True when a person has already acted on this job that day, by hand or otherwise. */
const hasActed = (data: AppData, jobId: string, userId: string, date: string): boolean =>
  data.timeEntries.some((e) => e.jobId === jobId && e.userId === userId && e.clockIn.slice(0, 10) === date) ||
  data.workReports.some((r) => r.jobId === jobId && r.userId === userId && r.date === date);

/** At least one person has entered something by hand. Simulation never starts from nothing. */
const hasManualWork = (data: AppData, jobId: string): boolean =>
  data.timeEntries.some((e) => e.jobId === jobId && !e.simulated) ||
  data.workReports.some((r) => r.jobId === jobId && !r.simulated);

const crewSteps = (data: AppData, job: Job, assignmentId: string): Step[] => {
  const item = data.assignments.find((a) => a.id === assignmentId)!;
  const { userId, date } = item;
  const jobId = job.id;
  const roll = spread(userId, date);
  const hours = 6 + (roll % 5) / 2; // 6 to 8 hours, to the half hour
  const start = new Date(Math.max(Date.parse(data.now), Date.parse(`${date}T13:00:00.000Z`)));
  const end = new Date(start.getTime() + hours * 3_600_000).toISOString();
  const missingPhoto = roll % 4 === 0;
  const counted = item.unit === 'loads';
  const already = data.workReports
    .filter((r) => r.jobId === jobId && r.date === date && r.status !== 'returned')
    .reduce((sum, r) => sum + r.quantity, 0);
  const quantity = counted ? Math.max(1, Math.min(item.targetQuantity, dailyLoadLimit(job) - already)) : 0;
  return [
    { actorId: userId, command: { type: 'clockIn', jobId } as Command, at: start.toISOString() },
    ...(missingPhoto
      ? []
      : [
          {
            actorId: userId,
            command: {
              type: 'addEvidence',
              jobId,
              label: 'Excavation in progress',
              image: 'trench',
              category: 'Progress',
            } as Command,
          },
        ]),
    { actorId: userId, command: { type: 'clockOut', jobId } as Command, at: end },
    {
      actorId: userId,
      command: {
        type: 'submitWorkReport',
        jobId,
        date,
        quantity,
        note: 'Simulated crew report for the demonstration.',
        issue: roll % 3 === 0 ? 'Soft ground slowed the dig (simulated).' : undefined,
      } as Command,
    },
  ];
};

/**
 * Guided demonstration only. When the presenter moves on as the Foreman, every other assigned employee who has
 * nothing recorded for a work day gets a realistic clock-in, clock-out, photo and report, made with the same
 * commands a real crew uses. Everything made here is marked simulated. Nothing manual is changed, nothing is
 * created twice, and no work is verified, closed or invoiced.
 */
export function simulateCrew(data: AppData, jobId: string = SCENARIO_JOB_ID): AppData {
  const job = data.jobs.find((item) => item.id === jobId);
  if (!data.guidedDemo || job?.stage !== 'in_progress' || !job.dispatch || !hasManualWork(data, jobId)) return data;

  const before = {
    entries: new Set(data.timeEntries.map((e) => e.id)),
    reports: new Set(data.workReports.map((r) => r.id)),
    evidence: new Set(job.evidence.map((e) => e.id)),
    done: new Set(job.checklist.filter((i) => i.done).map((i) => i.id)),
  };

  const waiting = assignmentsOf(data, job)
    .filter((a) => !currentReport(data, a) && !hasActed(data, jobId, a.userId, a.date))
    .sort((a, b) => a.date.localeCompare(b.date) || a.userId.localeCompare(b.userId));
  if (waiting.length === 0) return data;

  let next = data;
  for (const item of waiting) {
    const current = next.jobs.find((j) => j.id === jobId)!;
    next = tryGroup(next, crewSteps(next, current, item.id));
  }

  // The simulated lead finishes the checklist, so the Foreman has a complete picture to verify.
  const lead = waiting[0].userId;
  const open = next.jobs.find((j) => j.id === jobId)!;
  const left = open.checklist.filter((i) => !i.done && i.kind !== 'inspection');
  if (left.length > 0) {
    const needsPhoto =
      left.some((i) => i.kind === 'evidence') &&
      unlinkedEvidence(open).length < left.filter((i) => i.kind === 'evidence').length;
    const categorised = left.some((i) => i.kind === 'evidence' && i.category);
    next = tryGroup(
      next,
      categorised
        ? // Each photo item gets a photo of the category it asks for, taken just before it is ticked.
          left.flatMap((item): Step[] => [
            ...(item.kind === 'evidence' && item.category
              ? [
                  {
                    actorId: lead,
                    command: {
                      type: 'addEvidence',
                      jobId,
                      label: item.label,
                      image: item.category === 'Before' ? 'site' : 'grade',
                      category: item.category,
                    } as Command,
                  },
                ]
              : []),
            ...checklistSteps(jobId, lead, [item.id]),
          ])
        : [
            ...(needsPhoto ? [{ actorId: lead, command: sitePhoto(jobId) }] : []),
            ...checklistSteps(
              jobId,
              lead,
              left.map((i) => i.id),
            ),
          ],
    );
  }

  const done = next.jobs.find((j) => j.id === jobId)!;
  const photoIds = new Set(done.evidence.filter((e) => !before.evidence.has(e.id)).map((e) => e.id));
  const result: AppData = {
    ...next,
    timeEntries: next.timeEntries.map((e) => (before.entries.has(e.id) ? e : { ...e, simulated: true })),
    workReports: next.workReports.map((r) => (before.reports.has(r.id) ? r : { ...r, simulated: true })),
    jobs: next.jobs.map((j) =>
      j.id !== jobId
        ? j
        : {
            ...j,
            evidence: j.evidence.map((e) => (photoIds.has(e.id) ? { ...e, simulated: true } : e)),
            checklist: j.checklist.map((i) => (i.done && !before.done.has(i.id) ? { ...i, simulated: true } : i)),
          },
    ),
  };
  return result;
}
