import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { day, money } from '../../domain/format';
import type { Job } from '../../domain/types';
import { useCan, useData } from '../../stores/useHerOpsStore';
import { Facts, NeedsRole } from '../shell/Common';
import { act } from '../shell/ui';

/** Schedule and dispatch for a fixed-price service: no estimate, approvals, trucks or locate. */
export const ServicePlan: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const allowed = useCan('act.schedule', job.companyId);
  const seesMoney = useCan('data.finance', job.companyId);
  const [date, setDate] = useState(job.schedule?.date ?? data.now.slice(0, 10));
  const [startTime, setStartTime] = useState(job.schedule?.startTime ?? '06:00');
  const foremen = data.users.filter((user) => user.role === 'foreman');
  const crew = data.users.filter((user) => user.role === 'employee' && !user.driver);
  const [foremanId, setForemanId] = useState(foremen[0]?.id ?? '');
  const [chosen, setChosen] = useState<string[]>([]);
  const price = job.servicePrice;
  const toggle = (id: string) =>
    setChosen((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
  return (
    <div data-testid="service-plan">
      <Facts
        items={[
          ['Community', job.project],
          ['Address', job.address],
          ['Requested by', job.request.from],
          [
            'Price',
            price?.complimentary
              ? 'Complimentary first service'
              : seesMoney && price
                ? `${money(price.cents)} (sample price)`
                : 'Standard price',
          ],
        ]}
      />
      {data.weatherRisk && (
        <p className="warning" data-testid="weather-note">
          Weather risk flagged. Rescheduling is recommended.
        </p>
      )}
      {!allowed ? (
        <NeedsRole roles={['owner']} what="Scheduling and dispatch" />
      ) : (
        <>
          <h3 style={{ fontSize: '0.95rem' }}>
            {job.schedule ? `Scheduled ${day(job.schedule.date)}` : 'Schedule the work'}
          </h3>
          <div className="fields">
            <label className="field">
              Work date
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </label>
            <label className="field">
              Start time
              <input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
            </label>
          </div>
          <IonButton
            fill={job.schedule ? 'outline' : 'solid'}
            onClick={() =>
              act(
                { type: 'schedule', jobId: job.id, date, startTime, truckCount: 0 },
                job.schedule ? 'Rescheduled.' : 'Scheduled.',
              )
            }
          >
            {job.schedule ? 'Reschedule' : 'Confirm schedule'}
          </IonButton>
          {job.stage === 'scheduled' && (
            <>
              <h3 style={{ fontSize: '0.95rem' }}>Crew</h3>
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
              <fieldset style={{ border: 0, padding: 0, margin: '8px 0' }}>
                <legend className="muted">Field employees</legend>
                {crew.map((user) => (
                  <label key={user.id} style={{ display: 'block' }}>
                    <input type="checkbox" checked={chosen.includes(user.id)} onChange={() => toggle(user.id)} />{' '}
                    {user.name}
                    {user.available ? '' : ' (off)'}
                  </label>
                ))}
              </fieldset>
              <IonButton
                onClick={() =>
                  act(
                    {
                      type: 'dispatch',
                      jobId: job.id,
                      foremanId,
                      employeeIds: chosen,
                      truckIds: [],
                      driverIds: [],
                      equipmentIds: [],
                    },
                    'Dispatched.',
                  )
                }
              >
                Dispatch job
              </IonButton>
            </>
          )}
        </>
      )}
    </div>
  );
};
