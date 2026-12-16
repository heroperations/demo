import type { Job } from './types';

/** The one standard scope line that can be dropped; its silt fence then leaves the price. */
export const EROSION_LINE = 'Install erosion control around the work area';

/** Standard lines the price is built on. Removing or rewording one would leave it billed. */
export const missingCoreLines = (job: Job, scope: string[]): string[] =>
  (job.analysis?.scope ?? []).filter((line) => line !== EROSION_LINE && !scope.includes(line));

/** Scope lines that nobody has put a price on: not from the analysis and not priced since. */
export function unpricedLines(job: Job): string[] {
  const priced = new Set([...(job.analysis?.scope ?? []), ...(job.extras ?? []).map((item) => item.line)]);
  return job.scope.filter((line) => !priced.has(line));
}
