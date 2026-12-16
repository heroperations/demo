import { IonButton, IonPage, useIonRouter } from '@ionic/react';

import { DIFFICULTY } from '../../domain/estimate';
import type { Difficulty, Job } from '../../domain/types';
import { EvidenceList, EvidencePicker } from '../../features/jobs/panels/InspectionPanel';
import { Checks } from '../../features/jobs/panels/SchedulePanels';
import { useInspectionForm } from '../../features/jobs/panels/forms';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { MobileScreen } from '../MobileScreen';
import { jobPath } from '../ui';

import { WithJob } from './JobScreen';
import { ContinueAs } from './common';

const Form: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const equipment = useHerOpsStore((state) => state.data.equipment);
  const router = useIonRouter();
  const { form, set, save } = useInspectionForm(job);
  const done = () => {
    if (!save()) return;
    if (router.canGoBack()) router.goBack();
    else router.push(jobPath(job.id), 'back', 'replace');
  };
  const dimension = (key: 'lengthFt' | 'widthFt' | 'depthFt', label: string) => (
    <label className="field">
      {label} (ft)
      <input
        type="number"
        inputMode="decimal"
        min="0"
        value={form[key]}
        onChange={(event) => set({ [key]: event.target.value })}
      />
    </label>
  );
  return (
    <MobileScreen
      title="Site inspection"
      back={jobPath(job.id)}
      footer={
        role === 'foreman' ? (
          <IonButton expand="block" onClick={done}>
            Save inspection and estimate
          </IonButton>
        ) : (
          <ContinueAs role="foreman" />
        )
      }
    >
      <div className="page" data-testid="inspection">
        {job.estimate && <p className="warning">Changing measurements, conditions or equipment withdraws approvals.</p>}
        <div className="fields">
          {dimension('lengthFt', 'Length')}
          {dimension('widthFt', 'Width')}
          {dimension('depthFt', 'Depth')}
          <label className="field">
            Access and slope
            <select value={form.difficulty} onChange={(event) => set({ difficulty: event.target.value as Difficulty })}>
              {Object.entries(DIFFICULTY).map(([value, item]) => (
                <option key={value} value={value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field wide">
            Site conditions (required)
            <input
              type="text"
              placeholder="For example: firm clay, dry"
              value={form.conditions}
              onChange={(event) => set({ conditions: event.target.value })}
            />
          </label>
        </div>
        <details className="m-more">
          <summary>Equipment ({form.equipmentIds.length} selected)</summary>
          <Checks
            legend="Equipment required"
            items={equipment}
            value={form.equipmentIds}
            onChange={(equipmentIds) => set({ equipmentIds })}
          />
        </details>
        <details className="m-more">
          <summary>Notes and photos ({job.evidence.length})</summary>
          <label className="field">
            Additional notes
            <textarea rows={2} value={form.notes} onChange={(event) => set({ notes: event.target.value })} />
          </label>
          <EvidenceList job={job} />
          <EvidencePicker job={job} />
        </details>
      </div>
    </MobileScreen>
  );
};

const InspectScreen: React.FC = () => (
  <IonPage>
    <WithJob>{(job) => <Form key={job.revision} job={job} />}</WithJob>
  </IonPage>
);

export default InspectScreen;
