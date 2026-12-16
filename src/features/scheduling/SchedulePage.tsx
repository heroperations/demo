import { PERSONA } from '../../data/catalog';
import { day } from '../../domain/format';
import { visibleJobs } from '../../domain/permissions';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { Forecast } from '../jobs/panels/SchedulePanels';
import { JobRows, Page, Panel } from '../shell/Common';
import { userName } from '../shell/names';

const SchedulePage: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const jobs = visibleJobs(data.jobs, PERSONA[role], role);
  const booked = jobs.filter((job) => job.schedule && !['completed', 'invoiced', 'released'].includes(job.stage));
  const dates = [...new Set(booked.map((job) => job.schedule!.date))].sort();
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
      {dates.length === 0 && <p className="muted">No work is booked.</p>}
      {dates.map((date) => (
        <Panel key={date} title={day(date)}>
          {booked
            .filter((job) => job.schedule!.date === date)
            .map((job) => (
              <div key={job.id}>
                <JobRows jobs={[job]} empty="" />
                <p className="muted">
                  {job.schedule!.startTime} · {job.schedule!.truckCount} trucks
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
      ))}
    </Page>
  );
};

export default SchedulePage;
