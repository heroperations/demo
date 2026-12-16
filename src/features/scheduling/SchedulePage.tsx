import { Link } from 'react-router-dom';

import { day, plural } from '../../domain/format';
import { visibleJobs } from '../../domain/permissions';
import type { Job } from '../../domain/types';
import { isStormDay, workDates, workDaysFor } from '../../domain/weather';
import { useActorId, useHerOpsStore } from '../../stores/useHerOpsStore';
import { Forecast } from '../jobs/panels/SchedulePanels';
import { JobRows, Page, Panel } from '../shell/Common';
import { userName } from '../shell/names';

const SchedulePage: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const me = useActorId();
  const jobs = visibleJobs(data.jobs, me, role);
  const booked = jobs.filter((job) => job.schedule && !['completed', 'invoiced', 'released'].includes(job.stage));
  const daysOf = (job: Job) =>
    workDates(job.schedule!.date, workDaysFor(job.estimate!.loads, job.schedule!.truckCount));
  const dates = [...new Set(booked.flatMap(daysOf))].sort();
  const toSchedule = jobs.filter((job) => job.stage === 'approved');
  return (
    <Page title="Scheduling" lede="Dates, trucks, crews and weather.">
      <Panel title="Weather">
        <Forecast />
      </Panel>
      {role === 'owner' && (
        <Panel title="Approved and waiting for a date" action={toSchedule.length > 0}>
          <JobRows jobs={toSchedule} empty="Nothing is waiting to be scheduled." />
        </Panel>
      )}
      <Panel title="Day-by-day board">
        {booked.length === 0 ? (
          <p className="muted">No work is booked.</p>
        ) : (
          <div className="board-scroll" tabIndex={0} role="region" aria-label="Work days">
            <table className="board">
              <thead>
                <tr>
                  <th scope="col">Job</th>
                  {dates.map((date) => (
                    <th scope="col" key={date}>
                      {day(date)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {booked.map((job) => (
                  <tr key={job.id}>
                    <th scope="row">
                      <Link to={`/app/jobs/${job.id}`}>{job.number}</Link>
                      <small>{job.title}</small>
                    </th>
                    {dates.map((date) => (
                      <td key={date}>
                        {daysOf(job).includes(date) && (
                          <span className={data.weatherRisk && isStormDay(date, true) ? 'block storm' : 'block'}>
                            {plural(job.schedule!.truckCount, 'truck')}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {booked.length > 0 && (
        <Panel title="Crews and equipment">
          {booked.map((job) => (
            <div key={job.id}>
              <JobRows jobs={[job]} empty="" />
              <p className="muted">
                {job.schedule!.startTime} · {plural(job.schedule!.truckCount, 'truck')}
                {job.dispatch
                  ? ` · ${job.dispatch.employeeIds.map((id) => userName(data, id)).join(', ')} · ${job.dispatch.equipmentIds
                      .map((id) => data.equipment.find((e) => e.id === id)?.name)
                      .join(', ')}`
                  : ' · crew not yet dispatched'}
                {data.weatherRisk && !job.schedule!.weatherRisk ? ' · review for weather' : ''}
              </p>
            </div>
          ))}
        </Panel>
      )}
    </Page>
  );
};

export default SchedulePage;
