import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { driversFor } from '../../../data/scripts';
import { day, money, plural } from '../../../domain/format';
import type { Job } from '../../../domain/types';
import {
  dueDate,
  EARLIEST_START,
  finishDate,
  forecast,
  isStormDay,
  recommend,
  TRIPS_PER_TRUCK_PER_DAY,
} from '../../../domain/weather';
import { useHerOpsStore } from '../../../stores/useHerOpsStore';
import { Facts, NeedsRole, Panel } from '../../shell/Common';
import { userName } from '../../shell/names';
import { act } from '../../shell/ui';

export const Forecast: React.FC = () => {
  const risk = useHerOpsStore((state) => state.data.weatherRisk);
  return (
    <>
      <span className="sim">Simulated forecast</span>
      <div className="forecast">
        {forecast(risk).map((item) => (
          <div key={item.date} className={item.rainChance >= 40 ? 'risk' : undefined}>
            <strong>{day(item.date)}</strong>
            <span className="muted">
              {item.summary} · rain {item.rainChance}%
            </span>
          </div>
        ))}
      </div>
    </>
  );
};

export const SchedulePanel: React.FC<{ job: Job; primary: boolean }> = ({ job, primary }) => {
  const role = useHerOpsStore((state) => state.role);
  const data = useHerOpsStore((state) => state.data);
  const { weatherRisk, users, trucks } = data;
  const setWeatherRisk = useHerOpsStore((state) => state.setWeatherRisk);
  const estimate = job.estimate!;
  const advice = recommend(estimate, weatherRisk);
  const due = dueDate(job.request.requestedBy);
  // Both follow the recommendation until the planner chooses otherwise.
  const [chosenDate, setDate] = useState<string | null>(job.schedule?.date ?? null);
  const date = chosenDate ?? advice.date;
  const [startTime, setStartTime] = useState(job.schedule?.startTime ?? '07:00');
  const [chosen, setChosen] = useState<number | null>(job.schedule?.truckCount ?? null);
  const truckCount = chosen ?? advice.truckCount;
  const finish = finishDate(date, estimate.loads, truckCount);
  const stale = job.schedule && weatherRisk && !job.schedule.weatherRisk;

  return (
    <Panel title={primary ? 'Schedule the work' : 'Change the schedule'} action={primary} testId="scheduling">
      <Forecast />
      <div className="advice" data-testid="recommendation">
        <strong>
          Recommended: start {day(advice.date)} with {plural(advice.truckCount, 'truck')}
        </strong>
        <span>
          {advice.delayDays > 0
            ? `${day(EARLIEST_START)} is forecast for storms. Waiting ${plural(advice.delayDays, 'day')} avoids about ${money(advice.avoidedStandbyCents)} of trucks standing by (illustrative).`
            : `Dry forecast. ${estimate.loads} loads at ${TRIPS_PER_TRUCK_PER_DAY} trips per truck per day.`}
        </span>
        <span>
          {plural(advice.workDays, 'work day')}, finishing {day(advice.finish)}; the customer asked for{' '}
          {job.request.requestedBy}.
        </span>
      </div>
      {isStormDay(date, weatherRisk) && (
        <p className="warning" role="status">
          Storms are forecast on {day(date)}. Trucks and crew could stand idle and the ground may not hold.
        </p>
      )}
      {finish > due && (
        <p className="warning" role="status">
          This plan finishes {day(finish)}, after the customer&rsquo;s date of {job.request.requestedBy}.
        </p>
      )}
      {stale && <p className="hint">This plan was made before the weather risk. Save it again to confirm.</p>}
      <Facts
        items={[
          ['Loads to move', estimate.loads],
          ['This plan finishes', day(finish)],
          ['Trucks in fleet', trucks.length],
          ['Crew marked available', users.filter((u) => u.role === 'employee' && !u.driver && u.available).length],
        ]}
      />
      {role === 'owner' ? (
        <>
          <div className="fields">
            <label className="field">
              Work date
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </label>
            <label className="field">
              Start time
              <input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
            </label>
            <label className="field">
              Trucks
              <select value={truckCount} onChange={(event) => setChosen(Number(event.target.value))}>
                {trucks.map((_, index) => (
                  <option key={index} value={index + 1}>
                    {index + 1}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="buttons pinned">
            <IonButton
              onClick={() =>
                act({ type: 'schedule', jobId: job.id, date, startTime, truckCount }, 'Schedule confirmed.')
              }
            >
              Confirm schedule
            </IonButton>
            <IonButton fill="outline" onClick={() => setWeatherRisk(!weatherRisk)}>
              {weatherRisk ? 'Clear weather risk' : 'Simulate weather risk'}
            </IonButton>
          </div>
        </>
      ) : (
        <NeedsRole roles={['owner']} what="Scheduling" />
      )}
      {job.schedule && (
        <p className="hint">
          Booked: {day(job.schedule.date)} at {job.schedule.startTime}, {plural(job.schedule.truckCount, 'truck')}
          {job.dispatch ? `, Foreman ${userName(data, job.dispatch.foremanId)}` : ''}.
        </p>
      )}
    </Panel>
  );
};

const Checks: React.FC<{
  legend: string;
  items: { id: string; name: string; disabled?: boolean }[];
  value: string[];
  onChange: (value: string[]) => void;
}> = ({ legend, items, value, onChange }) => (
  <fieldset className="checks">
    <legend>{legend}</legend>
    {items.map((item) => (
      <label key={item.id}>
        <input
          type="checkbox"
          disabled={item.disabled}
          checked={value.includes(item.id)}
          onChange={(event) =>
            onChange(event.target.checked ? [...value, item.id] : value.filter((id) => id !== item.id))
          }
        />
        {item.name}
        {item.disabled ? ' (unavailable)' : ''}
      </label>
    ))}
  </fieldset>
);

/** Digging without a utility locate is the one gap that must be closed before dispatch. */
export const LocateCheck: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const [ticket, setTicket] = useState(`TX811-${job.number.slice(4)}`);
  if (job.locate) {
    return (
      <p className="advice">
        <strong>Utility locate confirmed</strong>
        <span>Ticket {job.locate.ticket}</span>
      </p>
    );
  }
  return (
    <div className="warning" data-testid="locate">
      <strong>Utility locate not confirmed. Dispatch is blocked.</strong>
      {role === 'owner' || role === 'foreman' ? (
        <div className="inline-form">
          <label className="field">
            Locate ticket number (sample)
            <input type="text" value={ticket} onChange={(event) => setTicket(event.target.value)} />
          </label>
          <IonButton onClick={() => act({ type: 'confirmLocate', jobId: job.id, ticket }, 'Utility locate recorded.')}>
            Confirm locate
          </IonButton>
        </div>
      ) : (
        <NeedsRole roles={['owner', 'foreman']} what="Confirming the locate" />
      )}
    </div>
  );
};

export const DispatchPanel: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const { users, trucks, equipment } = useHerOpsStore((state) => state.data);
  const foremen = users.filter((user) => user.role === 'foreman');
  const [foremanId, setForemanId] = useState(foremen[0]?.id ?? '');
  const [employeeIds, setEmployeeIds] = useState(['user-employee', 'user-hale']);
  const [truckIds, setTruckIds] = useState(() => trucks.slice(0, job.schedule?.truckCount ?? 1).map((t) => t.id));
  const [equipmentIds, setEquipmentIds] = useState(job.inspection?.equipmentIds ?? []);
  const [driverIds, setDriverIds] = useState(() => driversFor(truckIds));

  return (
    <Panel title="Dispatch crew and equipment" action testId="dispatch">
      <LocateCheck job={job} />
      {role === 'owner' ? (
        <>
          <div className="fields">
            <label className="field">
              Foreman
              <select value={foremanId} onChange={(event) => setForemanId(event.target.value)}>
                {foremen.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Checks
            legend="Field crew"
            items={users
              .filter((u) => u.role === 'employee' && !u.driver)
              .map((u) => ({ ...u, disabled: !u.available }))}
            value={employeeIds}
            onChange={setEmployeeIds}
          />
          <Checks
            legend={`Trucks (schedule calls for ${job.schedule?.truckCount})`}
            items={trucks}
            value={truckIds}
            onChange={(ids) => {
              setTruckIds(ids);
              // Each truck brings its usual driver; the planner can still change who drives.
              setDriverIds(driversFor(ids));
            }}
          />
          <Checks
            legend={`Drivers (one per truck, ${driverIds.length} of ${truckIds.length} chosen)`}
            items={users.filter((u) => u.driver)}
            value={driverIds}
            onChange={setDriverIds}
          />
          <Checks legend="Equipment" items={equipment} value={equipmentIds} onChange={setEquipmentIds} />
          <IonButton
            className="pinned"
            onClick={() =>
              act(
                { type: 'dispatch', jobId: job.id, foremanId, employeeIds, truckIds, driverIds, equipmentIds },
                'Dispatched. The crew can see this job now.',
              )
            }
          >
            Dispatch job
          </IonButton>
        </>
      ) : (
        <NeedsRole roles={['owner']} what="Dispatching" />
      )}
    </Panel>
  );
};
