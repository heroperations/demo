import { IonButton, IonItem, IonLabel, IonList, IonNote } from '@ionic/react';
import { useState } from 'react';

import { day, money, plural } from '../../domain/format';
import { awaitingCustomer } from '../../domain/stages';
import { subcontractorOf } from '../../domain/subcontractors';
import type { Job } from '../../domain/types';
import { EARLIEST_START, isStormDay, TRIPS_PER_TRUCK_PER_DAY } from '../../domain/weather';
import { CustomerPrice } from '../../features/jobs/panels/CustomerDecision';
import { Checks, Forecast, LocateCheck } from '../../features/jobs/panels/SchedulePanels';
import { decide } from '../../features/jobs/panels/customer';
import { useDispatchForm, useScheduleForm } from '../../features/jobs/panels/forms';
import { userName } from '../../features/shell/names';
import { useCan, useData, useHerOpsStore } from '../../stores/useHerOpsStore';
import { Sheet } from '../MobileScreen';

import { JobFrame } from './JobFrame';
import { ContinueAs, Step } from './common';

/** Approved, but not yet accepted by the customer. */
const AcceptStep: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);
  return (
    <JobFrame
      job={job}
      footer={
        role === 'owner' ? (
          <>
            <IonButton fill="outline" onClick={() => setOpen(true)}>
              Declined…
            </IonButton>
            <IonButton expand="block" color="success" onClick={() => decide(job, true, note)}>
              Record acceptance
            </IonButton>
          </>
        ) : (
          <ContinueAs role="owner" />
        )
      }
    >
      <Step title="Customer acceptance" testId="acceptance">
        <CustomerPrice job={job} />
      </Step>
      <Sheet title="Customer declined" open={open} onClose={() => setOpen(false)}>
        <label className="field">
          Why did the customer decline?
          <input type="text" value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <IonButton
          color="danger"
          expand="block"
          fill="outline"
          onClick={() => {
            if (decide(job, false, note)) setOpen(false);
          }}
        >
          Send back for revision
        </IonButton>
      </Sheet>
    </JobFrame>
  );
};

export const ApprovedStep: React.FC<{ job: Job }> = ({ job }) =>
  awaitingCustomer(job) ? <AcceptStep job={job} /> : <ScheduleStep job={job} />;

const ScheduleStep: React.FC<{ job: Job }> = ({ job }) => {
  const seesMoney = useCan('data.finance', job.companyId);
  const role = useHerOpsStore((state) => state.role);
  const trucks = useHerOpsStore((state) => state.data.trucks);
  const setWeatherRisk = useHerOpsStore((state) => state.setWeatherRisk);
  const form = useScheduleForm(job);
  const { advice, date, startTime, truckCount, finish, weatherRisk } = form;
  const [open, setOpen] = useState(false);
  return (
    <JobFrame
      job={job}
      footer={
        role === 'owner' ? (
          <>
            <IonButton fill="outline" onClick={() => setOpen(true)}>
              Change
            </IonButton>
            <IonButton expand="block" onClick={form.confirm}>
              Confirm schedule
            </IonButton>
          </>
        ) : (
          <ContinueAs role="owner" />
        )
      }
    >
      <Step title="Schedule the work" testId="scheduling">
        <p className="m-total">
          {day(date)} · {plural(truckCount, 'truck')}
        </p>
        <div className="advice" data-testid="recommendation">
          <strong>
            Recommended: start {day(advice.date)} with {plural(advice.truckCount, 'truck')}
          </strong>
          <span>
            {advice.delayDays > 0
              ? `${day(EARLIEST_START)} is forecast for storms. Waiting ${plural(advice.delayDays, 'day')} avoids ${seesMoney ? `about ${money(advice.avoidedStandbyCents)} of ` : ''}trucks standing by${seesMoney ? ' (illustrative)' : ''}.`
              : `Dry forecast. ${job.estimate!.loads} loads at ${TRIPS_PER_TRUCK_PER_DAY} trips per truck per day.`}
          </span>
        </div>
        <p className="muted">
          Finishes {day(finish)} at {startTime} starts. Customer asked for {job.request.requestedBy}.
        </p>
        {isStormDay(date, weatherRisk) && <p className="warning">Storms are forecast on {day(date)}.</p>}
        {form.late && <p className="warning">This plan finishes after the customer&rsquo;s date.</p>}
      </Step>
      <Sheet title="Change the plan" open={open} onClose={() => setOpen(false)}>
        <Forecast />
        <div className="fields">
          <label className="field">
            Work date
            <input type="date" value={date} onChange={(event) => form.setDate(event.target.value)} />
          </label>
          <label className="field">
            Start time
            <input type="time" value={startTime} onChange={(event) => form.setStartTime(event.target.value)} />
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
        <IonButton fill="outline" expand="block" onClick={() => setWeatherRisk(!weatherRisk)}>
          {weatherRisk ? 'Clear weather risk' : 'Simulate weather risk'}
        </IonButton>
      </Sheet>
    </JobFrame>
  );
};

type Picker = 'foreman' | 'crew' | 'trucks' | 'equipment';

export const ScheduledStep: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const data = useData();
  const form = useDispatchForm(job);
  const [picker, setPicker] = useState<Picker | null>(null);
  const rows: { key: Picker; label: string; value: string }[] = [
    { key: 'foreman', label: 'Foreman', value: userName(data, form.foremanId) },
    { key: 'crew', label: 'Crew', value: form.employeeIds.map((id) => userName(data, id)).join(', ') || 'None' },
    ...(job.outsourced
      ? []
      : ([
          {
            key: 'trucks',
            label: 'Trucks and drivers',
            value: `${form.truckIds.length} trucks, ${form.driverIds.length} drivers`,
          },
          { key: 'equipment', label: 'Equipment', value: plural(form.equipmentIds.length, 'machine') },
        ] as { key: Picker; label: string; value: string }[])),
  ];
  return (
    <JobFrame
      job={job}
      footer={
        role === 'owner' ? (
          <IonButton expand="block" onClick={form.dispatch}>
            Dispatch job
          </IonButton>
        ) : (
          <ContinueAs role="owner" />
        )
      }
    >
      <Step title="Dispatch crew and equipment" testId="dispatch">
        <LocateCheck job={job} />
        {job.outsourced && (
          <p className="hint">{subcontractorOf(data, job)?.name} brings its own trucks, drivers and equipment.</p>
        )}
        {role === 'owner' ? (
          <IonList className="m-picks">
            {rows.map((row) => (
              <IonItem key={row.key} button detail onClick={() => setPicker(row.key)}>
                <IonLabel>{row.label}</IonLabel>
                <IonNote slot="end">{row.value}</IonNote>
              </IonItem>
            ))}
          </IonList>
        ) : null}
      </Step>
      <Sheet
        title={rows.find((row) => row.key === picker)?.label ?? ''}
        open={picker !== null}
        onClose={() => setPicker(null)}
      >
        {picker === 'foreman' && (
          <label className="field">
            Foreman
            <select value={form.foremanId} onChange={(event) => form.setForemanId(event.target.value)}>
              {form.foremen.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {picker === 'crew' && (
          <Checks legend="Field crew" items={form.crew} value={form.employeeIds} onChange={form.setEmployeeIds} />
        )}
        {picker === 'trucks' && (
          <>
            <Checks
              legend={`Trucks (schedule calls for ${job.schedule?.truckCount})`}
              items={data.trucks}
              value={form.truckIds}
              onChange={form.setTruckIds}
            />
            <Checks
              legend={`Drivers (one per truck, ${form.driverIds.length} of ${form.truckIds.length} chosen)`}
              items={form.drivers}
              value={form.driverIds}
              onChange={form.setDriverIds}
            />
          </>
        )}
        {picker === 'equipment' && (
          <Checks legend="Equipment" items={data.equipment} value={form.equipmentIds} onChange={form.setEquipmentIds} />
        )}
      </Sheet>
    </JobFrame>
  );
};
