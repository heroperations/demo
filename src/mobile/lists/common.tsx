import { IonItem, IonLabel, IonList } from '@ionic/react';
import type { ReactNode } from 'react';

import { day, money } from '../../domain/format';
import type { Job } from '../../domain/types';
import { StageBadge } from '../../features/shell/Common';
import { customerName } from '../../features/shell/names';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { jobPath } from '../ui';

/** A list screen. The header names it on screen; the heading is for screen readers. */
export const ListPage: React.FC<{ title: string; children: ReactNode }> = ({ title, children }) => (
  <div className="page m-list">
    <h1>{title}</h1>
    {children}
  </div>
);

export const Group: React.FC<{ title?: string; empty?: string; children: ReactNode[] | ReactNode }> = ({
  title,
  empty,
  children,
}) => {
  const none = Array.isArray(children) && children.length === 0;
  if (none && !empty) return null;
  return (
    <section className="m-group">
      {title && <h2>{title}</h2>}
      {none ? <p className="muted">{empty}</p> : <IonList>{children}</IonList>}
    </section>
  );
};

/** Two lines and a figure or status. */
export const Row: React.FC<{ to: string; title: string; sub?: ReactNode; end?: ReactNode }> = ({
  to,
  title,
  sub,
  end,
}) => (
  <IonItem routerLink={to} detail={false}>
    <IonLabel>
      <h3>{title}</h3>
      {sub && <p>{sub}</p>}
    </IonLabel>
    {end && <span slot="end">{end}</span>}
  </IonItem>
);

export const JobList: React.FC<{ title?: string; empty?: string; jobs: Job[] }> = ({ title, empty, jobs }) => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  return (
    <Group title={title} empty={empty}>
      {jobs.map((job) => (
        <Row
          key={job.id}
          to={jobPath(job.id)}
          title={job.title}
          sub={[
            job.number,
            customerName(data, job),
            job.schedule ? day(job.schedule.date) : '',
            job.estimate && role !== 'employee' ? money(job.estimate.totalCents) : '',
          ]
            .filter(Boolean)
            .join(' · ')}
          end={<StageBadge stage={job.stage} />}
        />
      ))}
    </Group>
  );
};
