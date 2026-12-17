import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { day, money, plural } from '../../../domain/format';
import { isInternalCrew, subcontractorOf } from '../../../domain/subcontractors';
import type { Job } from '../../../domain/types';
import { EARLIEST_START, forecast, isStormDay, TRIPS_PER_TRUCK_PER_DAY } from '../../../domain/weather';
import { useCan, useData, useHerOpsStore } from '../../../stores/useHerOpsStore';
import { Facts, NeedsRole, Panel } from '../../shell/Common';
import { userName } from '../../shell/names';
import { act } from '../../shell/ui';

import { useDispatchForm, useScheduleForm } from './forms';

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
  const seesMoney = useCan('data.finance', job.companyId);
  const role = useHerOpsStore((state) => state.role);
  const data = useData();
  const { users, trucks } = data;
  const setWeatherRisk = useHerOpsStore((state) => state.setWeatherRisk);
  const estimate = job.estimate!;
  const form = useScheduleForm(job);
  const { weatherRisk, advice, date, setDate, startTime, setStartTime, truckCount, finish, stale } = form;

  return (
    <Panel title={primary ? 'Schedule the work' : 'Change the schedule'} action={primary} testId="scheduling">
      <Forecast />
      <div className="advice" data-testid="recommendation">
        <strong>
          Recommended: start {day(advice.date)} with {plural(advice.truckCount, 'truck')}
        </strong>
        <span>
          {advice.delayDays > 0
            ? `${day(EARLIEST_START)} is forecast for storms. Waiting ${plural(advice.delayDays, 'day')} avoids ${seesMoney ? `about ${money(advice.avoidedStandbyCents)} of ` : ''}trucks standing by${seesMoney ? ' (illustrative)' : ''}.`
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
      {form.late && (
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
          ['Crew marked available', users.filter((u) => isInternalCrew(u) && u.available).length],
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
              <select value={truckCount} onChange={(event) => form.setTruckCount(Number(event.target.value))}>
                {trucks.map((_, index) => (
                  <option key={index} value={index + 1}>
                    {index + 1}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="buttons">
            <IonButton onClick={form.confirm}>Confirm schedule</IonButton>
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

export const Checks: React.FC<{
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
  const data = useData();
  const { trucks, equipment } = data;
  const form = useDispatchForm(job);
  const { foremen, foremanId, setForemanId, employeeIds, setEmployeeIds, truckIds, driverIds, equipmentIds } = form;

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
          <Checks legend="Field crew" items={form.crew} value={employeeIds} onChange={setEmployeeIds} />
          {job.outsourced ? (
            <p className="hint">
              {subcontractorOf(data, job)?.name} brings its own trucks, drivers and equipment. Only its crew can be
              assigned, and the Foreman still verifies every report.
            </p>
          ) : (
            <>
              <Checks
                legend={`Trucks (schedule calls for ${job.schedule?.truckCount})`}
                items={trucks}
                value={truckIds}
                onChange={form.setTruckIds}
              />
              <Checks
                legend={`Drivers (one per truck, ${driverIds.length} of ${truckIds.length} chosen)`}
                items={form.drivers}
                value={driverIds}
                onChange={form.setDriverIds}
              />
              <Checks legend="Equipment" items={equipment} value={equipmentIds} onChange={form.setEquipmentIds} />
            </>
          )}
          <IonButton onClick={form.dispatch}>Dispatch job</IonButton>
        </>
      ) : (
        <NeedsRole roles={['owner']} what="Dispatching" />
      )}
    </Panel>
  );
};
