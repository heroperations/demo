import type { Analysis, Job } from '../types';

/** Simulated AI interpretation. It is built from the request and never sets quantities or prices. */
export function analysisFor(job: Job): Analysis {
  const { lengthFt, widthFt, depthFt, requestedBy, instructions, missing } = job.request;
  return {
    requirements: [`Excavation at ${job.address}`, `Requested completion by ${requestedBy}`, instructions],
    scope: [
      `Excavate an area of about ${lengthFt} ft × ${widthFt} ft to ${depthFt} ft deep`,
      'Load and haul spoil off site',
      'Install erosion control around the work area',
      'Grade the excavation floor for inspection',
    ],
    known: [`Length about ${lengthFt} ft`, `Width about ${widthFt} ft`, `Depth about ${depthFt} ft`],
    missing: [...missing],
    assumptions: ['Spoil is clean native soil', 'Trucks can reach the work area', 'No rock excavation is needed'],
    nextSteps: ['Send the Foreman to verify dimensions', 'Confirm utility locates', 'Estimate after inspection'],
  };
}
