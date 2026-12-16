import { findings, gapsIn } from '../extract';
import type { Analysis, Job } from '../types';

/** Simulated AI interpretation. It is built from the request and never sets quantities or prices. */
export function analysisFor(job: Job): Analysis {
  const found = findings(job.request.body);
  const of = (field: string) => found.filter((item) => item.field === field).map((item) => item.value);
  const [length = 'unknown', width = 'unknown', depth = 'unknown'] = [...of('length'), ...of('width'), ...of('depth')];
  const requestedBy = of('date')[0] ?? 'no date given';
  const missing = gapsIn(job.request.body);
  return {
    requirements: [`Excavation at ${job.address}`, `Requested completion by ${requestedBy}`, ...of('instruction')],
    scope: [
      `Excavate an area of about ${length} × ${width} to ${depth} deep`,
      'Load and haul spoil off site',
      'Install erosion control around the work area',
      'Grade the excavation floor for inspection',
    ],
    known: [`Length about ${length}`, `Width about ${width}`, `Depth about ${depth}`],
    missing,
    assumptions: ['Spoil is clean native soil', 'Trucks can reach the work area', 'No rock excavation is needed'],
    nextSteps: ['Send the Foreman to verify dimensions', 'Confirm utility locates', 'Estimate after inspection'],
  };
}
