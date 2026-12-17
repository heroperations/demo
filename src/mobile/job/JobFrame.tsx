import { IonItem, IonLabel, IonList } from '@ionic/react';
import type { ReactNode } from 'react';

import { day } from '../../domain/format';
import { STAGES, stageIndex } from '../../domain/stages';
import type { Job } from '../../domain/types';
import { StageBadge } from '../../features/shell/Common';
import { customerName } from '../../features/shell/names';
import { useData, useHerOpsStore } from '../../stores/useHerOpsStore';
import { MobileScreen } from '../MobileScreen';
import { jobPath } from '../ui';

import { sectionsFor } from './sections';

/** The job summary: what it is, the one next step, and rows that open everything else. */
export const JobFrame: React.FC<{ job: Job; footer?: ReactNode; children: ReactNode }> = ({
  job,
  footer,
  children,
}) => {
  const data = useData();
  const role = useHerOpsStore((state) => state.role);
  const sections = sectionsFor(
    job,
    role,
    data.invoices.some((item) => item.jobId === job.id),
  );
  return (
    <MobileScreen title={job.number} back="/app/jobs" footer={footer} resetKey={job.stage}>
      <div className="page m-job">
        <h1>{job.title}</h1>
        <p className="m-status">
          <StageBadge stage={job.stage} />
          <span>
            {stageIndex(job.stage) + 1} of {STAGES.length} · {customerName(data, job)}
            {job.schedule ? ` · ${day(job.schedule.date)}` : ''}
          </span>
        </p>
        {job.returnNote && job.stage === 'analyzed' && (
          <div className="notice error">Returned for revision: {job.returnNote}</div>
        )}
        {children}
      </div>
      <IonList className="m-rows m-records">
        {sections.map((section) => (
          <IonItem key={section.key} routerLink={jobPath(job.id, section.key)} detail>
            <IonLabel>{section.label}</IonLabel>
          </IonItem>
        ))}
      </IonList>
    </MobileScreen>
  );
};
