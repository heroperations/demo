import { Link } from 'react-router-dom';

import { day, money } from '../../domain/format';
import type { Job } from '../../domain/types';
import { useCan, useData } from '../../stores/useHerOpsStore';
import { Page, Panel } from '../shell/Common';

const Assignment: React.FC<{ jobs: Job[] }> = ({ jobs }) =>
  jobs.length === 0 ? (
    <span className="badge ok">Available</span>
  ) : (
    <>
      {jobs.map((job) => (
        <Link key={job.id} className="badge warn" to={`/app/jobs/${job.id}`}>
          {job.number} · {job.schedule ? day(job.schedule.date) : ''}
        </Link>
      ))}
    </>
  );

const EquipmentPage: React.FC = () => {
  const data = useData();
  const seesMoney = useCan('data.finance');
  const active = data.jobs.filter((job) => ['dispatched', 'in_progress'].includes(job.stage));
  const holding = (id: string) =>
    active.filter((job) => job.dispatch?.equipmentIds.includes(id) || job.dispatch?.truckIds.includes(id));
  return (
    <Page title="Equipment" lede="Machines and trucks, current assignments and sample maintenance.">
      <Panel title="Machines">
        <ul className="rows">
          {data.equipment.map((item) => (
            <li key={item.id}>
              <div className="row">
                <div>
                  <strong>{item.name}</strong>
                  <small>
                    {item.type}
                    {seesMoney ? ` · ${money(item.hourlyRateCents)} per hour (illustrative)` : ''}
                  </small>
                  {item.maintenance.map((record) => (
                    <small key={record.date}>
                      Maintenance {day(record.date)}: {record.note}
                    </small>
                  ))}
                </div>
                <Assignment jobs={holding(item.id)} />
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Trucks">
        <ul className="rows">
          {data.trucks.map((truck) => (
            <li key={truck.id}>
              <div className="row">
                <div>
                  <strong>{truck.name}</strong>
                  <small>{truck.capacityYd3} yd³ capacity</small>
                </div>
                <Assignment jobs={holding(truck.id)} />
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </Page>
  );
};

export default EquipmentPage;
