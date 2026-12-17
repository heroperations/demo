import { Link } from 'react-router-dom';

import { campaignStats } from '../../domain/campaign';
import { dateTime, money } from '../../domain/format';
import { useCan, useData } from '../../stores/useHerOpsStore';
import { Facts, Panel } from '../shell/Common';

/** Resident requests that arrived through the portal and still need to be scheduled. */
const ResidentRequests: React.FC = () => {
  const data = useData();
  const waiting = data.jobs.filter((job) => job.householdId && job.stage === 'approved');
  if (waiting.length === 0) return null;
  return (
    <Panel title="Resident requests to schedule" testId="resident-requests">
      <ul className="rows">
        {waiting.map((job) => (
          <li key={job.id}>
            <Link to={`/app/jobs/${job.id}`}>
              <strong>{job.number}</strong> · {data.services.find((s) => s.id === job.serviceId)?.name} ·{' '}
              {data.households.find((h) => h.id === job.householdId)?.name}
              <small>
                {' '}
                · {job.servicePrice?.complimentary ? 'complimentary' : 'paid'} · {dateTime(job.request.receivedAt)}
              </small>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
};

/** HOA campaign results, counted from the demonstration's own records, plus one labelled illustration. */
export const CampaignPanel: React.FC = () => {
  const data = useData();
  const seesMoney = useCan('data.finance');
  const stats = campaignStats(data);
  if (stats.households === 0) return null;
  return (
    <>
      <ResidentRequests />
      <Panel title="HOA campaign performance" testId="campaign">
        <Facts
          items={[
            ['Registered households', `${stats.registered} of ${stats.households}`],
            ['Service requests', String(stats.requests)],
            ['Complimentary services', String(stats.complimentaryUsed)],
            ['Paid repeat services', String(stats.paidRepeat)],
            ['Completed', String(stats.completed)],
            ...(seesMoney
              ? ([
                  ['Invoiced', money(stats.invoicedCents)],
                  ['Released to customers', money(stats.releasedCents)],
                  [
                    'Campaign cost absorbed',
                    stats.costPending > 0 && stats.costAbsorbedCents === 0
                      ? 'Pending recorded hours'
                      : money(stats.costAbsorbedCents),
                  ],
                  ['Revenue potential (illustration)', money(stats.illustrationCents)],
                ] as [string, string][])
              : []),
          ]}
        />
        <p className="hint">
          Counts and amounts come from the records in this demonstration. Revenue potential is an illustration, not a
          forecast: registered households times the average of the invented sample prices.
        </p>
        <details>
          <summary>Households ({stats.rows.length})</summary>
          <ul className="rows" data-testid="households">
            {stats.rows.map((row) => (
              <li key={row.id}>
                <div className="row">
                  <div>
                    <strong>{row.name}</strong>
                    <small>
                      {row.requests} requests · complimentary {row.complimentaryUsed ? 'used' : 'available'} ·{' '}
                      {row.paid} paid · last: {row.lastService ?? 'none'}
                    </small>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </details>
      </Panel>
    </>
  );
};
