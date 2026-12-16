import { IonButton } from '@ionic/react';
import { useState } from 'react';

import SampleImage from '../../../components/SampleImage';
import { SAMPLE_IMAGES } from '../../../components/sampleImages';
import { DIFFICULTY } from '../../../domain/estimate';
import type { Difficulty, Job } from '../../../domain/types';
import { useHerOpsStore } from '../../../stores/useHerOpsStore';
import { NeedsRole, Panel } from '../../shell/Common';
import { act } from '../../shell/ui';

export const EvidenceList: React.FC<{ job: Job }> = ({ job }) => (
  <div className="evidence">
    {job.evidence.map((item) => (
      <figure key={item.id}>
        <SampleImage kind={item.image} />
        <figcaption>{item.label}</figcaption>
      </figure>
    ))}
  </div>
);

export const EvidencePicker: React.FC<{ job: Job }> = ({ job }) => (
  <div className="buttons">
    {Object.entries(SAMPLE_IMAGES).map(([image, label]) => (
      <IonButton
        key={image}
        fill="outline"
        className="small"
        onClick={() => act({ type: 'addEvidence', jobId: job.id, label, image }, 'Sample photo added.')}
      >
        Add photo: {label}
      </IonButton>
    ))}
  </div>
);

export const InspectionPanel: React.FC<{ job: Job; primary: boolean }> = ({ job, primary }) => {
  const role = useHerOpsStore((state) => state.role);
  const equipment = useHerOpsStore((state) => state.data.equipment);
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

  if (role !== 'foreman') {
    if (!primary) return null;
    return (
      <Panel title="Site inspection" action>
        <NeedsRole roles={['foreman']} what="Recording a site inspection" />
      </Panel>
    );
  }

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
    <Panel title={saved ? 'Revise the site inspection' : 'Site inspection'} action={primary} testId="inspection">
      {!primary && <p className="muted">Changing measurements, conditions or equipment withdraws approvals.</p>}
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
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
        }}
      >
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
              placeholder="For example: firm clay, dry, clear access"
              value={form.conditions}
              onChange={(event) => set({ conditions: event.target.value })}
            />
          </label>
          <label className="field wide">
            Additional notes
            <textarea rows={2} value={form.notes} onChange={(event) => set({ notes: event.target.value })} />
          </label>
        </div>
        <fieldset className="checks">
          <legend>Equipment required</legend>
          {equipment.map((item) => (
            <label key={item.id}>
              <input
                type="checkbox"
                checked={form.equipmentIds.includes(item.id)}
                onChange={(event) =>
                  set({
                    equipmentIds: event.target.checked
                      ? [...form.equipmentIds, item.id]
                      : form.equipmentIds.filter((id) => id !== item.id),
                  })
                }
              />
              {item.name}
            </label>
          ))}
        </fieldset>
        <IonButton type="submit" className="pinned">
          Save inspection and estimate
        </IonButton>
      </form>
      <h3 style={{ fontSize: '0.9rem' }}>Photo evidence (sample illustrations)</h3>
      <EvidenceList job={job} />
      <EvidencePicker job={job} />
    </Panel>
  );
};
