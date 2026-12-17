import { Link } from 'react-router-dom';

import { SCENARIO_JOB_ID } from '../../../data/requests';
import { dateTime, money } from '../../../domain/format';
import { visibleJobs } from '../../../domain/permissions';
import { alerts, summary } from '../../../domain/reports';
import { STAGE_INFO } from '../../../domain/stages';
import { useActorId, useData, useHerOpsStore } from '../../../stores/useHerOpsStore';
import { CampaignPanel } from '../../hoa/CampaignPanel';
import ValueSummary from '../../jobs/ValueSummary';
import { Bars, JobRows, Page, Panel, Stat } from '../../shell/Common';
import { userName } from '../../shell/names';

const OwnerDashboard: React.FC = () => {
  const data = useData();
  const totals = summary(data);
  const story = data.jobs.find((job) => job.id === SCENARIO_JOB_ID);
  const notices = alerts(data);
  const scheduled = data.jobs.filter((job) => ['scheduled', 'dispatched', 'in_progress'].includes(job.stage));
  const mine = data.jobs.filter((job) => STAGE_INFO[job.stage].role === 'owner' && job.stage !== 'received');
  const unbilled = data.jobs
    .filter((job) => job.stage === 'completed')
    .reduce((sum, job) => sum + (job.estimate?.totalCents ?? job.servicePrice?.cents ?? 0), 0);
  const money4 = [
    { label: 'Open estimates and work', value: totals.pipelineCents - unbilled, tone: 'navy' },
    { label: 'Finished, not yet invoiced', value: unbilled, tone: 'gold' },
    { label: 'Invoice drafts awaiting release', value: totals.draftCents, tone: 'gold' },
    { label: 'Released invoices', value: totals.releasedCents, tone: 'green' },
  ];
  return (
    <Page title="Executive dashboard" lede={`As of ${dateTime(data.now)} · demonstration data`}>
      <div className="stats hero-stats">
        <Stat label="Waiting on your decision" value={mine.length} />
        <Stat label="Money one step from billing" value={money(unbilled + totals.draftCents)} />
        <Stat label="Released invoices" value={money(totals.releasedCents)} />
      </div>
      <div className="cols">
        <Panel title="Needs your decision" action={mine.length > 0}>
          <JobRows jobs={mine} empty="Nothing is waiting on you." />
          {notices.length > 0 && (
            <ul className="rows">
              {notices.map((alert) => (
                <li key={alert.jobId + alert.text}>
                  <Link className="row alert" to={`/app/jobs/${alert.jobId}`}>
                    {alert.text}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Where the money is">
          <Bars items={money4.map((item) => ({ ...item, text: money(item.value) }))} />
        </Panel>
      </div>
      {story?.estimate && <ValueSummary job={story} />}
      <div className="stats compact">
        <Stat label="Incoming requests" value={totals.incoming} />
        <Stat label="Pending approvals" value={totals.pendingApprovals} />
        <Stat label="Active jobs" value={totals.active} />
        <Stat label="Scheduled work" value={totals.scheduled} />
        <Stat label="Crew available" value={`${totals.crewAvailable} of ${totals.crewTotal}`} />
      </div>
      <CampaignPanel />
      <div className="cols">
        <Panel title="Scheduled and in progress">
          <JobRows jobs={scheduled} empty="No work is scheduled." />
        </Panel>
        <Panel title="Recent activity">
          <ul className="rows">
            {data.audit.slice(0, 6).map((event) => (
              <li key={event.id}>
                <div className="row">
                  <div>
                    {event.summary}
                    <small>
                      {userName(data, event.userId)} · {dateTime(event.at)}
                    </small>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </Page>
  );
};

const DashboardPage: React.FC = () => {
  const data = useData();
  const me = useActorId();
  const role = useHerOpsStore((state) => state.role);
  if (role === 'owner') return <OwnerDashboard />;

  if (role === 'foreman') {
    return (
      <Page title="Foreman home" lede="Inspections and approvals waiting on you.">
        <Panel title="Pending your approval">
          <JobRows jobs={data.jobs.filter((job) => job.stage === 'estimated')} empty="No estimates are waiting." />
        </Panel>
        <Panel title="Awaiting site inspection">
          <JobRows jobs={data.jobs.filter((job) => job.stage === 'analyzed')} empty="No inspections are waiting." />
        </Panel>
        <Panel title="Crews and completion reviews">
          <JobRows
            jobs={data.jobs.filter((job) => ['dispatched', 'in_progress', 'submitted'].includes(job.stage))}
            empty="No crews are out."
          />
        </Panel>
      </Page>
    );
  }

  if (role === 'employee') {
    const mine = visibleJobs(data.jobs, me, role);
    return (
      <Page title="Today" lede="Your assignments and time.">
        <Panel title="Current assignments">
          <JobRows
            jobs={mine.filter((job) => ['dispatched', 'in_progress'].includes(job.stage))}
            empty="Nothing is assigned to you right now."
          />
        </Panel>
        <Panel title="Finished work">
          <JobRows
            jobs={mine.filter((job) => !['dispatched', 'in_progress'].includes(job.stage))}
            empty="No finished work yet."
          />
        </Panel>
      </Page>
    );
  }

  const totals = summary(data);
  return (
    <Page title="Accounting home" lede="Completed work and invoices.">
      <div className="stats">
        <Stat label="Draft invoices" value={money(totals.draftCents)} />
        <Stat label="Released invoices" value={money(totals.releasedCents)} />
      </div>
      <CampaignPanel />
      <Panel title="Ready to invoice">
        <JobRows jobs={data.jobs.filter((job) => job.stage === 'completed')} empty="No completed jobs are waiting." />
      </Panel>
      <Panel title="Awaiting Owner release">
        <JobRows jobs={data.jobs.filter((job) => job.stage === 'invoiced')} empty="No drafts are waiting." />
      </Panel>
    </Page>
  );
};

export default DashboardPage;
