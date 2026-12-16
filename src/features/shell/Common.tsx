import { IonButton } from '@ionic/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { day, money } from '../../domain/format';
import { ROLE_LABEL } from '../../domain/permissions';
import { STAGE_INFO } from '../../domain/stages';
import type { Job, Role, Stage } from '../../domain/types';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

import { customerName } from './names';
import { clearNotice } from './ui';

const TONE: Record<Stage, string> = {
  received: 'info',
  analyzed: 'info',
  estimated: 'warn',
  owner_review: 'warn',
  approved: 'ok',
  scheduled: 'ok',
  dispatched: 'info',
  in_progress: 'info',
  submitted: 'warn',
  completed: 'ok',
  invoiced: 'warn',
  released: 'ok',
};

export const StageBadge: React.FC<{ stage: Stage }> = ({ stage }) => (
  <span className={`badge ${TONE[stage]}`}>{STAGE_INFO[stage].label}</span>
);

export const Panel: React.FC<{ title?: string; action?: boolean; testId?: string; children: ReactNode }> = ({
  title,
  action,
  testId,
  children,
}) => (
  <section className={action ? 'panel action' : 'panel'} data-testid={testId}>
    {title && <h2>{title}</h2>}
    {children}
  </section>
);

export const Page: React.FC<{
  title: string;
  lede?: string;
  back?: { to: string; label: string };
  children: ReactNode;
}> = ({ title, lede, back, children }) => (
  <div className="page">
    {back && (
      <Link className="back" to={back.to}>
        ← {back.label}
      </Link>
    )}
    <h1>{title}</h1>
    {lede && <p className="lede">{lede}</p>}
    {children}
  </div>
);

/** Labeled horizontal bars. The figures are written out, so the bars are only a visual aid. */
export const Bars: React.FC<{ items: { label: string; value: number; text: string; tone?: string }[] }> = ({
  items,
}) => {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="bars">
      {items.map((item) => (
        <li key={item.label}>
          <span>{item.label}</span>
          <strong>{item.text}</strong>
          <i aria-hidden="true">
            <b className={item.tone} style={{ width: `${(item.value / max) * 100}%` }} />
          </i>
        </li>
      ))}
    </ul>
  );
};

export const Stat: React.FC<{ label: string; value: string | number }> = ({ label, value }) => (
  <div className="stat">
    <b>{value}</b>
    <span>{label}</span>
  </div>
);

export const Facts: React.FC<{ items: [string, ReactNode][] }> = ({ items }) => (
  <dl className="facts">
    {items.map(([label, value]) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);

export const JobRows: React.FC<{ jobs: Job[]; empty: string }> = ({ jobs, empty }) => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  if (jobs.length === 0) return <p className="muted">{empty}</p>;
  return (
    <ul className="rows">
      {jobs.map((job) => (
        <li key={job.id}>
          <Link className="row" to={`/app/jobs/${job.id}`}>
            <div>
              <strong>
                {job.number} · {job.title}
              </strong>
              <small>
                {customerName(data, job)}
                {job.schedule ? ` · ${day(job.schedule.date)}` : ''}
                {job.estimate && role !== 'employee' ? ` · ${money(job.estimate.totalCents)}` : ''}
              </small>
            </div>
            <StageBadge stage={job.stage} />
          </Link>
        </li>
      ))}
    </ul>
  );
};

/** Explains a role restriction and lets the presenter switch on purpose. */
export const NeedsRole: React.FC<{ roles: Role[]; what: string }> = ({ roles, what }) => {
  const setRole = useHerOpsStore((state) => state.setRole);
  return (
    <div>
      <p className="muted">
        {what} needs the {roles.map((r) => ROLE_LABEL[r]).join(' or ')} role.
      </p>
      <div className="buttons">
        {roles.map((role) => (
          <IonButton
            key={role}
            fill="outline"
            className="small"
            onClick={() => {
              clearNotice();
              setRole(role);
            }}
          >
            Switch to {ROLE_LABEL[role]}
          </IonButton>
        ))}
      </div>
    </div>
  );
};
