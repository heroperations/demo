import type { Job } from './types';

/** Scope lines that nobody has put a price on: not from the analysis and not priced since. */
export function unpricedLines(job: Job): string[] {
  const priced = new Set([...(job.analysis?.scope ?? []), ...(job.extras ?? []).map((item) => item.line)]);
  return job.scope.filter((line) => !priced.has(line));
}
