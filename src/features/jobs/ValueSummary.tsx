import { create } from 'zustand';

import { dateTime, money, plural } from '../../domain/format';
import { jobCosts } from '../../domain/reports';
import { STAGE_INFO, STAGES, stageIndex } from '../../domain/stages';
import type { Job, Stage } from '../../domain/types';
import { recommend, STANDBY_CENTS_PER_TRUCK_DAY } from '../../domain/weather';
import { useData } from '../../stores/useHerOpsStore';
import { Facts, Panel } from '../shell/Common';
import { userName } from '../shell/names';

/** Office handling minutes per step. These are assumptions to argue with, not measurements. */
const OFFICE_STEPS: { after: Stage; label: string; minutes: number }[] = [
  { after: 'analyzed', label: 'Check the read request', minutes: 5 },
  { after: 'estimated', label: 'Enter site measurements', minutes: 15 },
  { after: 'pricing', label: 'Scope approval', minutes: 3 },
  { after: 'owner_review', label: 'Price review', minutes: 3 },
  { after: 'approved', label: 'Financial approval', minutes: 3 },
  { after: 'scheduled', label: 'Choose date and trucks', minutes: 5 },
  { after: 'dispatched', label: 'Assign crew and drivers', minutes: 8 },
  { after: 'completed', label: 'Review completed work', minutes: 10 },
  { after: 'invoiced', label: 'Prepare invoice', minutes: 5 },
  { after: 'released', label: 'Release invoice', minutes: 2 },
];

/** Shared so a figure given in the meeting follows the viewer between screens. Never saved. */
const useAssumptions = create(() => ({ minutes: OFFICE_STEPS.map((step) => step.minutes), today: '' }));

/** The business case for one job: time, money protected and who signed. */
const ValueSummary: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const { minutes, today } = useAssumptions();
  const setMinutes = (next: number[]) => useAssumptions.setState({ minutes: next });
  const total = minutes.reduce((sum, value) => sum + (value || 0), 0);
  const done = OFFICE_STEPS.filter((step) => stageIndex(job.stage) >= stageIndex(step.after)).length;
  const costs = stageIndex(job.stage) >= stageIndex('submitted') ? jobCosts(data, job) : null;
  const protectedCents =
    job.schedule?.weatherRisk && job.estimate ? recommend(job.estimate, true).avoidedStandbyCents : 0;
  const invoice = data.invoices.find((item) => item.jobId === job.id);
  const saved = Number(today) - total;
  // What one stormy day would cost if the fleet were sent anyway.
  const atStake = job.estimate ? recommend(job.estimate, false).truckCount * STANDBY_CENTS_PER_TRUCK_DAY : 0;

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
          <b>{money(protectedCents || atStake)}</b>
          <span>
            {protectedCents > 0
              ? 'Truck standby avoided by waiting out the storm (illustrative)'
              : 'Truck standby at stake on one storm day, which the forecast check is there to avoid (illustrative)'}
          </span>
        </div>
      </div>
      <label className="field ask">
        How many office minutes does one job like this take today?
        <input
          type="number"
          min="0"
          inputMode="numeric"
          placeholder="Your figure"
          value={today}
          onChange={(event) => useAssumptions.setState({ today: event.target.value })}
        />
      </label>
      {today && (
        <p className="advice" role="status">
          <strong>{saved > 0 ? `${saved} minutes saved per job` : 'No time saved against that figure'}</strong>
          <span>
            Your figure of {today} minutes against {total} assumed here. A pilot would need to confirm both.
          </span>
        </p>
      )}
      <Facts
        items={[
          ['Price', job.estimate ? money(job.estimate.totalCents) : 'Not priced'],
          ['Office steps done', `${done} of ${OFFICE_STEPS.length}`],
          ['Current step', `${STAGE_INFO[job.stage].label} (${stageIndex(job.stage) + 1} of ${STAGES.length})`],
          [
            'Approved by',
            job.financialApproval
              ? [job.scopeApproval, job.pricingApproval, job.financialApproval]
                  .map((approval) => userName(data, approval!.byId))
                  .join(', then ')
              : 'Not yet',
          ],
          [
            'Contingency',
            costs ? (costs.profitCents === null ? 'Unknown' : money(costs.profitCents)) : 'After field work',
          ],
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
