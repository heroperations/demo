import { day, money } from '../../domain/format';
import { alerts, summary } from '../../domain/reports';
import { STAGE_INFO } from '../../domain/stages';
import { CampaignPanel } from '../../features/hoa/CampaignPanel';
import { userName } from '../../features/shell/names';
import { useData, useHerOpsStore } from '../../stores/useHerOpsStore';
import { jobPath } from '../ui';

import { Group, JobList, ListPage, Row } from './common';

/** The Owner opens on what needs deciding; figures follow. */
const OwnerHome: React.FC = () => {
  const data = useData();
  const totals = summary(data);
  const mine = data.jobs.filter((job) => STAGE_INFO[job.stage].role === 'owner' && job.stage !== 'received');
  const active = data.jobs.filter((job) => ['scheduled', 'dispatched', 'in_progress'].includes(job.stage));
  const unbilled = data.jobs
    .filter((job) => job.stage === 'completed')
    .reduce((sum, job) => sum + (job.estimate?.totalCents ?? job.servicePrice?.cents ?? 0), 0);
  return (
    <ListPage title="Executive dashboard">
      <JobList title="Needs your decision" empty="Nothing is waiting on you." jobs={mine} />
      <CampaignPanel />
      <Group title="Alerts">
        {alerts(data).map((alert) => (
          <Row key={alert.jobId + alert.text} to={jobPath(alert.jobId)} title={alert.text} />
        ))}
      </Group>
      <dl className="m-figures">
        <div>
          <dt>Ready to bill</dt>
          <dd>{money(unbilled + totals.draftCents)}</dd>
        </div>
        <div>
          <dt>Released</dt>
          <dd>{money(totals.releasedCents)}</dd>
        </div>
        <div>
          <dt>Active jobs</dt>
          <dd>{totals.active}</dd>
        </div>
        <div>
          <dt>Crew free</dt>
          <dd>
            {totals.crewAvailable} of {totals.crewTotal}
          </dd>
        </div>
      </dl>
      <JobList title="Scheduled and in progress" empty="No work is scheduled." jobs={active} />
      <details className="m-more">
        <summary>Recent activity</summary>
        <ul className="rows">
          {data.audit.slice(0, 6).map((event) => (
            <li key={event.id}>
              <div className="row">
                <div>
                  {event.summary}
                  <small>
                    {userName(data, event.userId)} · {day(event.at.slice(0, 10))}
                  </small>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </details>
    </ListPage>
  );
};

const OfficeHome: React.FC = () => {
  const data = useData();
  const role = useHerOpsStore((state) => state.role);
  if (role === 'owner') return <OwnerHome />;
  const at = (...stages: string[]) => data.jobs.filter((job) => stages.includes(job.stage));
  if (role === 'foreman') {
    return (
      <ListPage title="Foreman home">
        <JobList title="Pending your approval" empty="No estimates are waiting." jobs={at('estimated')} />
        <JobList title="Awaiting site inspection" empty="No inspections are waiting." jobs={at('analyzed')} />
        <JobList
          title="Crews and reviews"
          empty="No crews are out."
          jobs={at('dispatched', 'in_progress', 'submitted')}
        />
      </ListPage>
    );
  }
  return (
    <ListPage title="Accounting home">
      <CampaignPanel />
      <JobList title="Ready to invoice" empty="No completed jobs are waiting." jobs={at('completed')} />
      <JobList title="Awaiting Owner release" empty="No drafts are waiting." jobs={at('invoiced')} />
    </ListPage>
  );
};

export default OfficeHome;
