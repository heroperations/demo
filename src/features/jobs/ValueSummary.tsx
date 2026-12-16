import { useState } from 'react';

import { dateTime, money, plural } from '../../domain/format';
import { jobCosts } from '../../domain/reports';
import { STAGE_INFO, STAGES, stageIndex } from '../../domain/stages';
import type { Job, Stage } from '../../domain/types';
import { recommend } from '../../domain/weather';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { Facts, Panel } from '../shell/Common';
import { userName } from '../shell/names';

/** Office handling minutes per step. These are assumptions to argue with, not measurements. */
const OFFICE_STEPS: { after: Stage; label: string; minutes: number }[] = [
  { after: 'analyzed', label: 'Check the read request', minutes: 5 },
  { after: 'estimated', label: 'Enter site measurements', minutes: 15 },
  { after: 'owner_review', label: 'Foreman approval', minutes: 3 },
  { after: 'approved', label: 'Management approval', minutes: 3 },
  { after: 'scheduled', label: 'Choose date and trucks', minutes: 5 },
  { after: 'dispatched', label: 'Assign crew and drivers', minutes: 8 },
  { after: 'completed', label: 'Review completed work', minutes: 10 },
  { after: 'invoiced', label: 'Prepare invoice', minutes: 5 },
  { after: 'released', label: 'Release invoice', minutes: 2 },
];

/** The business case for one job: time, money protected and who signed. */
const ValueSummary: React.FC<{ job: Job }> = ({ job }) => {
  const data = useHerOpsStore((state) => state.data);
  const [minutes, setMinutes] = useState(() => OFFICE_STEPS.map((step) => step.minutes));
  const total = minutes.reduce((sum, value) => sum + (value || 0), 0);
  const done = OFFICE_STEPS.filter((step) => stageIndex(job.stage) >= stageIndex(step.after)).length;
  const costs = stageIndex(job.stage) >= stageIndex('submitted') ? jobCosts(data, job) : null;
  const protectedCents =
    job.schedule?.weatherRisk && job.estimate ? recommend(job.estimate, true).avoidedStandbyCents : 0;
  const invoice = data.invoices.find((item) => item.jobId === job.id);

  return (
    <Panel title={job.stage === 'released' ? 'Closing summary' : 'What this job is worth to the office'} testId="value">
      <div className="stats hero-stats">
        <div className="stat">
          <b>{total} min</b>
          <span>Office handling, request to invoice (assumed)</span>
        </div>
        <div className="stat">
          <b>24–72 h</b>
          <span>Elapsed turnaround today per the draft requirements; proposed target under 1 h. Not yet measured.</span>
        </div>
        <div className="stat">
          <b>{protectedCents > 0 ? money(protectedCents) : money(job.estimate?.totalCents ?? 0)}</b>
          <span>
            {protectedCents > 0
              ? 'Truck standby avoided by waiting out the storm (illustrative)'
              : job.stage === 'released'
                ? 'Billed, priced by fixed rules'
                : 'Price from fixed rules'}
          </span>
        </div>
      </div>
      <Facts
        items={[
          ['Office steps done', `${done} of ${OFFICE_STEPS.length}`],
          ['Current step', `${STAGE_INFO[job.stage].label} (${stageIndex(job.stage) + 1} of ${STAGES.length})`],
          [
            'Approved by',
            job.ownerApproval
              ? `${userName(data, job.foremanApproval!.byId)}, then ${userName(data, job.ownerApproval.byId)}`
              : 'Not yet',
          ],
          ['Margin and contingency', costs ? money(costs.profitCents) : 'After field work'],
          [
            'Invoice',
            invoice?.releasedAt ? `Released ${dateTime(invoice.releasedAt)}` : invoice ? 'Drafted' : 'Not yet',
          ],
        ]}
      />
      <details>
        <summary>Time assumptions behind the {plural(total, 'minute')}</summary>
        <div className="fields">
          {OFFICE_STEPS.map((step, index) => (
            <label className="field" key={step.after}>
              {step.label} (min)
              <input
                type="number"
                min="0"
                value={minutes[index]}
                onChange={(event) =>
                  setMinutes(minutes.map((value, i) => (i === index ? Number(event.target.value) : value)))
                }
              />
            </label>
          ))}
        </div>
        <p className="hint">
          Site visit, travel and excavation time are not included. Handling time is not the same as turnaround; a pilot
          would need to measure both.
        </p>
      </details>
    </Panel>
  );
};

export default ValueSummary;
