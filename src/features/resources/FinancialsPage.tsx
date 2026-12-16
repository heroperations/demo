import { Link } from 'react-router-dom';

import { money } from '../../domain/format';
import { finishedJobs, jobCosts, summary } from '../../domain/reports';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { Bars, Page, Panel, Stat } from '../shell/Common';

const FinancialsPage: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const totals = summary(data);
  const rows = finishedJobs(data).map((job) => ({ job, costs: jobCosts(data, job)! }));
  const estimated = data.jobs.reduce((sum, job) => sum + (job.estimate?.totalCents ?? 0), 0);
  const actual = rows.reduce((sum, row) => sum + (row.costs.actualCents ?? 0), 0);
  return (
    <Page title="Financial reporting" lede="Illustrative figures computed from the demonstration records.">
      <div className="stats">
        <Stat label="Estimate totals, all jobs" value={money(estimated)} />
        <Stat label="Actual costs, finished jobs" value={money(actual)} />
        <Stat label="Released, awaiting payment (simulated)" value={money(totals.releasedCents)} />
        <Stat label="Drafts awaiting release" value={money(totals.draftCents)} />
      </div>
      <Panel title="Price against actual cost, finished jobs">
        <Bars
          items={rows.flatMap(({ job, costs }) => [
            {
              label: `${job.number} price`,
              value: costs.estimatedCents,
              text: money(costs.estimatedCents),
              tone: 'navy',
            },
            {
              label: `${job.number} cost`,
              value: costs.actualCents ?? 0,
              text: costs.actualCents === null ? 'Unknown' : money(costs.actualCents),
              tone: 'gold',
            },
          ])}
        />
        <p className="hint">
          Cost is recorded hours and loads plus equipment, materials and mobilization assumed from the estimate.
        </p>
      </Panel>
      <Panel title="Job profitability (illustrative)">
        <ul className="rows">
          {rows.map(({ job, costs }) => (
            <li key={job.id}>
              <Link className="row" to={`/app/jobs/${job.id}`}>
                <div>
                  <strong>
                    {job.number} · {job.title}
                  </strong>
                  <small>
                    Price {money(costs.estimatedCents)} · cost{' '}
                    {costs.actualCents === null ? 'unknown' : money(costs.actualCents)} · {costs.actualHours} of{' '}
                    {costs.estimatedHours} hours
                  </small>
                </div>
                <span className={(costs.profitCents ?? -1) >= 0 ? 'badge ok' : 'badge warn'}>
                  {costs.profitCents === null ? 'Unknown' : money(costs.profitCents)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </Page>
  );
};

export default FinancialsPage;
