import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { SCENARIO_JOB_ID } from '../../data/requests';
import { hasScenarioJob } from '../../data/seed';
import { dateTime, day, money, plural } from '../../domain/format';
import { visibleJobs } from '../../domain/permissions';
import { STAGE_INFO, STAGES } from '../../domain/stages';
import { isStormDay, workDates, workDaysFor } from '../../domain/weather';
import { Forecast } from '../../features/jobs/panels/SchedulePanels';
import { StageBadge } from '../../features/shell/Common';
import { customerName, userName } from '../../features/shell/names';
import { notify } from '../../features/shell/ui';
import { useActorId, useHerOpsStore } from '../../stores/useHerOpsStore';
import { jobPath } from '../ui';

import { Group, JobList, ListPage, Row } from './common';

export const PhoneJobs: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const me = useActorId();
  const [stage, setStage] = useState('all');
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const jobs = visibleJobs(data.jobs, me, role).filter(
    (job) =>
      (stage === 'all' || job.stage === stage) &&
      `${job.number} ${job.title} ${customerName(data, job)}`.toLowerCase().includes(query),
  );
  return (
    <ListPage title={role === 'employee' ? 'My jobs' : 'Jobs'}>
      <div className="m-filters">
        <input
          type="search"
          aria-label="Search"
          placeholder="Search jobs"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select aria-label="Status" value={stage} onChange={(event) => setStage(event.target.value)}>
          <option value="all">All statuses</option>
          {STAGES.map((value) => (
            <option key={value} value={value}>
              {STAGE_INFO[value].label}
            </option>
          ))}
        </select>
      </div>
      <JobList jobs={[...jobs].reverse()} empty="No jobs match, or none are assigned to this role yet." />
    </ListPage>
  );
};

export const PhoneInbox: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const simulateRequest = useHerOpsStore((state) => state.simulateRequest);
  const requests = [...data.jobs].sort((a, b) => b.request.receivedAt.localeCompare(a.request.receivedAt));
  return (
    <ListPage title="AI inbox">
      {!hasScenarioJob(data) && (
        <IonButton
          expand="block"
          fill="outline"
          onClick={() => {
            simulateRequest();
            notify(`Request ${SCENARIO_JOB_ID.replace('job-', 'REQ-')} arrived (simulated email).`);
          }}
        >
          Simulate incoming request
        </IonButton>
      )}
      <Group>
        {requests.map((job) => (
          <Row
            key={job.id}
            to={jobPath(job.id)}
            title={job.request.subject}
            sub={`${customerName(data, job)} · ${dateTime(job.request.receivedAt)}`}
            end={<span className={job.analysis ? 'badge ok' : 'badge info'}>{job.analysis ? 'Analyzed' : 'New'}</span>}
          />
        ))}
      </Group>
    </ListPage>
  );
};

export const PhoneEstimates: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const me = useActorId();
  const jobs = visibleJobs(data.jobs, me, role).filter((job) => job.estimate);
  return (
    <ListPage title="Estimates">
      <Group empty="No estimates yet.">
        {[...jobs].reverse().map((job) => (
          <Row
            key={job.id}
            to={jobPath(job.id, 'estimate')}
            title={job.title}
            sub={`${job.number} · revision ${job.revision} · ${STAGE_INFO[job.stage].label}`}
            end={<strong>{money(job.estimate!.totalCents)}</strong>}
          />
        ))}
      </Group>
    </ListPage>
  );
};

export const PhoneApprovals: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const history = data.jobs
    .flatMap((job) =>
      [
        job.foremanApproval && { job, kind: 'Foreman', ...job.foremanApproval },
        job.ownerApproval && { job, kind: 'Management', ...job.ownerApproval },
      ].filter((item) => item !== undefined),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  const queues = [
    { title: 'Waiting for Foreman', stage: 'estimated', mine: role === 'foreman' },
    { title: 'Waiting for management', stage: 'owner_review', mine: role === 'owner' },
  ].sort((a, b) => Number(b.mine) - Number(a.mine));
  return (
    <ListPage title="Approvals">
      {queues.map((queue) => (
        <JobList
          key={queue.stage}
          title={queue.title}
          empty="Nothing is waiting."
          jobs={data.jobs.filter((job) => job.stage === queue.stage)}
        />
      ))}
      <Group title="Current approvals">
        {history.map((item) => (
          <Row
            key={`${item.job.id}-${item.kind}`}
            to={jobPath(item.job.id)}
            title={`${item.job.number} · ${item.kind} approval`}
            sub={`${userName(data, item.byId)} · revision ${item.revision} · ${dateTime(item.at)}`}
          />
        ))}
      </Group>
    </ListPage>
  );
};

/** A day-by-day list; the desktop board is a wide table. */
export const PhoneSchedule: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const me = useActorId();
  const jobs = visibleJobs(data.jobs, me, role);
  const booked = jobs
    .filter((job) => job.schedule && !['completed', 'invoiced', 'released'].includes(job.stage))
    .map((job) => ({
      job,
      days: workDates(job.schedule!.date, workDaysFor(job.estimate!.loads, job.schedule!.truckCount)),
    }));
  const dates = [...new Set(booked.flatMap((item) => item.days))].sort();
  return (
    <ListPage title="Scheduling">
      <details className="m-more" open={data.weatherRisk}>
        <summary>Weather forecast</summary>
        <Forecast />
      </details>
      {role === 'owner' && <JobList title="Waiting for a date" jobs={jobs.filter((job) => job.stage === 'approved')} />}
      {dates.length === 0 && <p className="muted">No work is booked.</p>}
      {dates.map((date) => (
        <Group key={date} title={day(date)}>
          {booked
            .filter((item) => item.days.includes(date))
            .map(({ job }) => (
              <Row
                key={job.id}
                to={jobPath(job.id)}
                title={job.title}
                sub={`${job.number} · ${job.schedule!.startTime} · ${plural(job.schedule!.truckCount, 'truck')}${
                  data.weatherRisk && isStormDay(date, true) ? ' · storms forecast' : ''
                }`}
                end={<StageBadge stage={job.stage} />}
              />
            ))}
        </Group>
      ))}
    </ListPage>
  );
};
