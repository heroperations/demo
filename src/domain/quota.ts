import { checklistProgress } from './checklist';
import type { AppData, Assignment, Job, WorkReport } from './types';
import { assignmentsOf, currentReport } from './work';

/**
 * The assignment the person is working on: the first one due that is not reported yet; else the latest they
 * reported, so they see the result; else the next one coming.
 */
export function activeAssignment(data: AppData, job: Job, userId: string): Assignment | undefined {
  const mine = assignmentsOf(data, job).filter((item) => item.userId === userId);
  const today = data.now.slice(0, 10);
  const due = mine.filter((item) => item.date <= today);
  return (
    due.find((item) => !currentReport(data, item)) ??
    due.filter((item) => currentReport(data, item)).pop() ??
    mine.find((item) => !currentReport(data, item)) ??
    mine[mine.length - 1]
  );
}

export interface Quota {
  assignment: Assignment;
  report?: WorkReport;
  assigned: number;
  completed: number;
  remaining: number;
  percent: number;
}

export function quotaOf(data: AppData, assignment: Assignment, job: Job): Quota {
  const report = currentReport(data, assignment);
  if (assignment.unit === 'tasks') {
    const percent = checklistProgress(job);
    return { assignment, report, assigned: 100, completed: percent, remaining: 100 - percent, percent };
  }
  const completed = report?.quantity ?? 0;
  const assigned = assignment.targetQuantity;
  return {
    assignment,
    report,
    assigned,
    completed,
    remaining: Math.max(0, assigned - completed),
    percent: Math.round((completed / Math.max(1, assigned)) * 1000) / 10,
  };
}
