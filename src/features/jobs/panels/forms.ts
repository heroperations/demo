/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- the form shapes are inferred */
/** Form state shared by the desktop panels and the phone screens, so both follow the same defaults. */
import { useState } from 'react';

import { driversFor } from '../../../data/scripts';
import { crewFor } from '../../../domain/subcontractors';
import type { Difficulty, Job } from '../../../domain/types';
import { dueDate, finishDate, recommend } from '../../../domain/weather';
import { useData, useHerOpsStore } from '../../../stores/useHerOpsStore';
import { act } from '../../shell/ui';

export function useInspectionForm(job: Job) {
  const saved = job.inspection;
  const [form, setForm] = useState({
    lengthFt: String(saved?.lengthFt ?? job.request.lengthFt),
    widthFt: String(saved?.widthFt ?? job.request.widthFt),
    depthFt: String(saved?.depthFt ?? job.request.depthFt),
    difficulty: (saved?.difficulty ?? 'standard') as Difficulty,
    conditions: saved?.conditions ?? '',
    equipmentIds: saved?.equipmentIds ?? ['exc-320', 'skid-259'],
    notes: saved?.notes ?? '',
  });
  const set = (changes: Partial<typeof form>) => setForm({ ...form, ...changes });
  const save = () =>
    act(
      {
        type: 'saveInspection',
        jobId: job.id,
        inspection: {
          ...form,
          lengthFt: Number(form.lengthFt),
          widthFt: Number(form.widthFt),
          depthFt: Number(form.depthFt),
        },
      },
      'Inspection saved and estimate calculated.',
    );
  return { form, set, save };
}

export function useScheduleForm(job: Job) {
  const weatherRisk = useHerOpsStore((state) => state.data.weatherRisk);
  const estimate = job.estimate!;
  const advice = recommend(estimate, weatherRisk);
  // Both follow the recommendation until the planner chooses otherwise.
  const [chosenDate, setDate] = useState<string | null>(job.schedule?.date ?? null);
  const date = chosenDate ?? advice.date;
  const [startTime, setStartTime] = useState(job.schedule?.startTime ?? '07:00');
  const [chosen, setTruckCount] = useState<number | null>(job.schedule?.truckCount ?? null);
  const truckCount = chosen ?? advice.truckCount;
  const finish = finishDate(date, estimate.loads, truckCount);
  return {
    weatherRisk,
    advice,
    date,
    setDate,
    startTime,
    setStartTime,
    truckCount,
    setTruckCount,
    finish,
    late: finish > dueDate(job.request.requestedBy),
    stale: Boolean(job.schedule && weatherRisk && !job.schedule.weatherRisk),
    confirm: () => act({ type: 'schedule', jobId: job.id, date, startTime, truckCount }, 'Schedule confirmed.'),
  };
}

export function useDispatchForm(job: Job) {
  const data = useData();
  const { users, trucks } = data;
  const candidates = crewFor(data, job);
  const foremen = users.filter((user) => user.role === 'foreman');
  const [foremanId, setForemanId] = useState(foremen[0]?.id ?? '');
  const [employeeIds, setEmployeeIds] = useState(() =>
    job.outsourced ? candidates.map((u) => u.id) : ['user-employee', 'user-hale'],
  );
  const [truckIds, setTrucks] = useState(() =>
    job.outsourced ? [] : trucks.slice(0, job.schedule?.truckCount ?? 1).map((t) => t.id),
  );
  const [equipmentIds, setEquipmentIds] = useState(job.outsourced ? [] : (job.inspection?.equipmentIds ?? []));
  const [driverIds, setDriverIds] = useState(() => driversFor(truckIds));
  return {
    foremen,
    foremanId,
    setForemanId,
    crew: candidates.map((u) => ({ ...u, disabled: !u.available })),
    employeeIds,
    setEmployeeIds,
    truckIds,
    // Each truck brings its usual driver; the planner can still change who drives.
    setTruckIds: (ids: string[]) => {
      setTrucks(ids);
      setDriverIds(driversFor(ids));
    },
    drivers: users.filter((u) => u.driver),
    driverIds,
    setDriverIds,
    equipmentIds,
    setEquipmentIds,
    dispatch: () =>
      act(
        { type: 'dispatch', jobId: job.id, foremanId, employeeIds, truckIds, driverIds, equipmentIds },
        'Dispatched. The crew can see this job now.',
      ),
  };
}
