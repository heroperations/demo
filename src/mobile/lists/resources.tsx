import { Link } from 'react-router-dom';

import { RATES } from '../../domain/estimate';
import { day, money } from '../../domain/format';
import { ROLE_LABEL } from '../../domain/permissions';
import { actualHours, finishedJobs, jobCosts, summary } from '../../domain/reports';
import { EROSION_LINE } from '../../domain/scope';
import type { Job } from '../../domain/types';
import { Bars } from '../../features/shell/Common';
import { customerName } from '../../features/shell/names';
import { useCan, useData } from '../../stores/useHerOpsStore';
import { jobPath } from '../ui';

import { Group, JobList, ListPage, Row } from './common';

/** A row that opens in place, so the list stays short. */
const Expand: React.FC<{ title: string; sub: string; end?: React.ReactNode; children: React.ReactNode }> = ({
  title,
  sub,
  end,
  children,
}) => (
  <details className="m-expand">
    <summary>
      <span>
        <strong>{title}</strong>
        <small>{sub}</small>
      </span>
      {end}
    </summary>
    <div>{children}</div>
  </details>
);

const JobLinks: React.FC<{ jobs: Job[] }> = ({ jobs }) => (
  <>
    {jobs.map((job) => (
      <Link key={job.id} className="m-jump" to={jobPath(job.id)}>
        {job.number} · {job.title}
      </Link>
    ))}
  </>
);

export const PhoneWorkforce: React.FC = () => {
  const data = useData();
  const seesMoney = useCan('data.finance');
  return (
    <ListPage title="Workforce">
      {data.users.map((user) => {
        const assigned = data.jobs.filter(
          (job) =>
            job.dispatch?.employeeIds.includes(user.id) ||
            job.dispatch?.driverIds.includes(user.id) ||
            job.dispatch?.foremanId === user.id,
        );
        const busy = assigned.some((job) => ['dispatched', 'in_progress'].includes(job.stage));
        const hours = [...new Set(data.timeEntries.filter((e) => e.userId === user.id).map((e) => e.jobId))].reduce(
          (sum, jobId) => sum + actualHours(data, jobId, user.id),
          0,
        );
        const status = !user.available ? 'Off today' : busy && user.role === 'employee' ? 'On a job' : 'Available';
        return (
          <Expand
            key={user.id}
            title={user.name}
            sub={user.driver ? 'Driver' : ROLE_LABEL[user.role]}
            end={<span className={status === 'Available' ? 'badge ok' : 'badge warn'}>{status}</span>}
          >
            <p className="muted">
              {user.title}
              {hours > 0
                ? ` · ${Math.round(hours * 100) / 100} hours logged${seesMoney ? ` · ${money(hours * RATES.laborCentsPerHour)} labor (illustrative)` : ''}`
                : ''}
            </p>
            <JobLinks jobs={assigned} />
          </Expand>
        );
      })}
    </ListPage>
  );
};

export const PhoneEquipment: React.FC = () => {
  const data = useData();
  const seesMoney = useCan('data.finance');
  const active = data.jobs.filter((job) => ['dispatched', 'in_progress'].includes(job.stage));
  const holding = (id: string) =>
    active.filter((job) => job.dispatch?.equipmentIds.includes(id) || job.dispatch?.truckIds.includes(id));
  const status = (jobs: Job[]) =>
    jobs.length === 0 ? (
      <span className="badge ok">Available</span>
    ) : (
      <span className="badge warn">{jobs.map((job) => job.number).join(', ')}</span>
    );
  const items = [
    ...data.equipment.map((item) => ({
      id: item.id,
      name: item.name,
      sub: item.type,
      notes: [
        ...(seesMoney ? [`${money(item.hourlyRateCents)} per hour (illustrative)`] : []),
        ...item.maintenance.map((record) => `Maintenance ${day(record.date)}: ${record.note}`),
      ],
    })),
    ...data.trucks.map((truck) => ({
      id: truck.id,
      name: truck.name,
      sub: `${truck.capacityYd3} yd³ capacity`,
      notes: [] as string[],
    })),
  ];
  return (
    <ListPage title="Equipment">
      {items.map((item) => (
        <Expand key={item.id} title={item.name} sub={item.sub} end={status(holding(item.id))}>
          {item.notes.map((note) => (
            <p key={note} className="muted">
              {note}
            </p>
          ))}
          <JobLinks jobs={holding(item.id)} />
        </Expand>
      ))}
    </ListPage>
  );
};

export const PhoneSuppliers: React.FC = () => {
  const data = useData();
  const seesMoney = useCan('data.finance');
  const needs = data.jobs.filter(
    (job) => job.estimate && job.inspection && !['completed', 'invoiced', 'released'].includes(job.stage),
  );
  return (
    <ListPage title="Materials and suppliers">
      <p className="hint">Illustrative prices. No orders or messages are sent.</p>
      {data.suppliers.map((supplier) => (
        <Expand
          key={supplier.id}
          title={supplier.name}
          sub={`${supplier.category} · ${supplier.leadDays === 0 ? 'same day' : `${supplier.leadDays} day lead`}`}
        >
          {data.materials
            .filter((material) => material.supplierId === supplier.id)
            .map((material) => (
              <p key={material.id}>
                {material.name}: {seesMoney ? <strong>{money(material.priceCents)}</strong> : null} / {material.unit}
              </p>
            ))}
        </Expand>
      ))}
      <Group title="Job material needs">
        {needs.map((job) => (
          <Row
            key={job.id}
            to={jobPath(job.id)}
            title={job.title}
            sub={`${job.number} · ${job.estimate!.loads} disposal loads${
              job.scope.includes(EROSION_LINE)
                ? ` · ${2 * (job.inspection!.lengthFt + job.inspection!.widthFt)} ft silt fence`
                : ''
            }`}
          />
        ))}
      </Group>
      {needs.length > 0 && <p className="hint">Suggestion: reserve dump capacity and order fence two days early.</p>}
    </ListPage>
  );
};

export const PhoneInvoices: React.FC = () => {
  const data = useData();
  return (
    <ListPage title="Invoicing">
      <JobList
        title="Ready to invoice"
        empty="No completed jobs are waiting."
        jobs={data.jobs.filter((job) => job.stage === 'completed')}
      />
      <Group title="Invoices" empty="No invoices yet.">
        {[...data.invoices].reverse().map((item) => {
          const job = data.jobs.find((j) => j.id === item.jobId)!;
          const released = item.status === 'released';
          return (
            <Row
              key={item.id}
              // A draft opens on the job, where the Owner releases it.
              to={released ? jobPath(job.id, 'invoice') : jobPath(job.id)}
              title={`${item.number} · ${money(item.totalCents)}`}
              sub={`${customerName(data, job)} · ${job.number}`}
              end={<span className={released ? 'badge ok' : 'badge warn'}>{released ? 'Released' : 'Draft'}</span>}
            />
          );
        })}
      </Group>
    </ListPage>
  );
};

export const PhoneFinancials: React.FC = () => {
  const data = useData();
  const totals = summary(data);
  const rows = finishedJobs(data).map((job) => ({ job, costs: jobCosts(data, job)! }));
  const figures = [
    ['Estimated, all jobs', data.jobs.reduce((sum, job) => sum + (job.estimate?.totalCents ?? 0), 0)],
    ['Cost, finished jobs', rows.reduce((sum, row) => sum + (row.costs.actualCents ?? 0), 0)],
    ['Released (simulated)', totals.releasedCents],
    ['Drafts', totals.draftCents],
  ] as const;
  return (
    <ListPage title="Financial reporting">
      <p className="hint">
        Illustrative. Cost is recorded hours and loads plus equipment, materials and mobilization assumed from the
        estimate.
      </p>
      <dl className="m-figures">
        {figures.map(([label, cents]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{money(cents)}</dd>
          </div>
        ))}
      </dl>
      <Group title="Profit by finished job">
        {rows.map(({ job, costs }) => (
          <Row
            key={job.id}
            to={jobPath(job.id)}
            title={job.title}
            sub={`${job.number} · price ${money(costs.estimatedCents)} · cost ${
              costs.actualCents === null ? 'unknown' : money(costs.actualCents)
            }`}
            end={
              <span className={(costs.profitCents ?? -1) >= 0 ? 'badge ok' : 'badge warn'}>
                {costs.profitCents === null ? 'Unknown' : money(costs.profitCents)}
              </span>
            }
          />
        ))}
      </Group>
      <details className="m-more">
        <summary>Price against cost chart</summary>
        <Bars
          items={rows.flatMap(({ job, costs }) => [
            {
              label: `${job.number} price`,
              value: costs.estimatedCents,
              text: money(costs.estimatedCents),
              tone: 'navy',
            },
            {
              label: `${job.number} cost`,
              value: costs.actualCents ?? 0,
              text: costs.actualCents === null ? 'Unknown' : money(costs.actualCents),
              tone: 'gold',
            },
          ])}
        />
      </details>
    </ListPage>
  );
};
