import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { day, money, plural } from '../../../domain/format';
import type { Job } from '../../../domain/types';
import { forecast, recommend } from '../../../domain/weather';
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
  const advice = recommend(job.estimate!, weatherRisk);
  const [date, setDate] = useState(job.schedule?.date ?? advice.date);
  const [startTime, setStartTime] = useState(job.schedule?.startTime ?? '07:00');
  // Follows the recommendation until the planner chooses a number.
  const [chosen, setChosen] = useState<number | null>(job.schedule?.truckCount ?? null);
  const truckCount = chosen ?? advice.truckCount;
  const stale = job.schedule && weatherRisk && !job.schedule.weatherRisk;

  return (
    <Panel title={primary ? 'Schedule the work' : 'Change the schedule'} action={primary} testId="scheduling">
      <Forecast />
      <div className={`notice ${weatherRisk ? 'error' : 'ok'}`} data-testid="recommendation">
        <span>
          Recommended: {plural(advice.truckCount, 'truck')} on {day(advice.date)}. {advice.reasoning}
          {weatherRisk ? ` Illustrative standby cost avoided: ${money(advice.avoidedStandbyCents)}.` : ''}
        </span>
      </div>
      {stale && <p className="hint">This plan was made before the weather risk. Save it again to confirm.</p>}
      <Facts
        items={[
          ['Loads to move', job.estimate!.loads],
          ['Trucks in fleet', trucks.length],
          ['Crew marked available', users.filter((u) => u.role === 'employee' && u.available).length],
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
          <div className="buttons">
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

export const DispatchPanel: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const { users, trucks, equipment } = useHerOpsStore((state) => state.data);
  const foremen = users.filter((user) => user.role === 'foreman');
  const [foremanId, setForemanId] = useState(foremen[0]?.id ?? '');
  const [employeeIds, setEmployeeIds] = useState(['user-employee', 'user-hale']);
  const [truckIds, setTruckIds] = useState(() => trucks.slice(0, job.schedule?.truckCount ?? 1).map((t) => t.id));
  const [equipmentIds, setEquipmentIds] = useState(job.inspection?.equipmentIds ?? []);

  return (
    <Panel title="Dispatch crew and equipment" action testId="dispatch">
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
            items={users.filter((u) => u.role === 'employee').map((u) => ({ ...u, disabled: !u.available }))}
            value={employeeIds}
            onChange={setEmployeeIds}
          />
          <Checks
            legend={`Trucks (schedule calls for ${job.schedule?.truckCount})`}
            items={trucks}
            value={truckIds}
            onChange={setTruckIds}
          />
          <Checks legend="Equipment" items={equipment} value={equipmentIds} onChange={setEquipmentIds} />
          <IonButton
            onClick={() =>
              act(
                { type: 'dispatch', jobId: job.id, foremanId, employeeIds, truckIds, equipmentIds },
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
