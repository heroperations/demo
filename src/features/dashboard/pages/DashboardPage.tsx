import { Link } from 'react-router-dom';

import { PERSONA } from '../../../data/catalog';
import { dateTime, money } from '../../../domain/format';
import { visibleJobs } from '../../../domain/permissions';
import { alerts, summary } from '../../../domain/reports';
import { useHerOpsStore } from '../../../stores/useHerOpsStore';
import { JobRows, Page, Panel, Stat } from '../../shell/Common';
import { userName } from '../../shell/names';

const OwnerDashboard: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const totals = summary(data);
  const notices = alerts(data);
  const scheduled = data.jobs.filter((job) => ['scheduled', 'dispatched', 'in_progress'].includes(job.stage));
  return (
    <Page title="Executive dashboard" lede={`As of ${dateTime(data.now)} · demonstration data`}>
      <div className="stats">
        <Stat label="Incoming requests" value={totals.incoming} />
        <Stat label="Pending approvals" value={totals.pendingApprovals} />
        <Stat label="Active jobs" value={totals.active} />
        <Stat label="Scheduled work" value={totals.scheduled} />
        <Stat label="Crew available" value={`${totals.crewAvailable} of ${totals.crewTotal}`} />
        <Stat label="Released invoices" value={money(totals.releasedCents)} />
        <Stat label="Draft invoices" value={money(totals.draftCents)} />
        <Stat label="Open estimate value" value={money(totals.pipelineCents)} />
      </div>
      <div className="cols">
        <Panel title="Operational alerts">
          {notices.length === 0 ? (
            <p className="muted">Nothing needs attention.</p>
          ) : (
            <ul className="rows">
              {notices.map((alert) => (
                <li key={alert.jobId + alert.text}>
                  <Link className="row" to={`/app/jobs/${alert.jobId}`}>
                    {alert.text}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Scheduled and in progress">
          <JobRows jobs={scheduled} empty="No work is scheduled." />
        </Panel>
      </div>
      <Panel title="Recent activity">
        <ul className="rows">
          {data.audit.slice(0, 8).map((event) => (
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
    </Page>
  );
};

const DashboardPage: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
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
    const mine = visibleJobs(data.jobs, PERSONA.employee, role);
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
