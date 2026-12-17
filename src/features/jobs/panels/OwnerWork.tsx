import { IonButton } from '@ionic/react';
import { useState } from 'react';

import type { Job } from '../../../domain/types';
import { outstandingOf } from '../../../domain/work';
import { useCan, useData } from '../../../stores/useHerOpsStore';
import { act } from '../../shell/ui';

import { Shortfalls } from './Shortfalls';

/** Management schedules whatever is still outstanding, with the same or different people. */
export const FollowUp: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const allowed = useCan('act.assign', job.companyId);
  const left = outstandingOf(data, job);
  const [date, setDate] = useState(data.now.slice(0, 10));
  const [quantity, setQuantity] = useState(String(left.remaining));
  const [chosen, setChosen] = useState<string[]>([]);
  if (!allowed || (left.remaining === 0 && left.openItems.length === 0)) return null;
  const crew = data.users.filter((user) => user.role === 'employee' && !user.driver);
  const toggle = (id: string) =>
    setChosen((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
  return (
    <div data-testid="follow-up">
      <h3 style={{ fontSize: '0.95rem' }}>Assign more work</h3>
      <div className="fields">
        <label className="field">
          Work date
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        {left.unit === 'loads' && (
          <label className="field">
            Loads to assign
            <input type="number" min="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </label>
        )}
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: '8px 0' }}>
        <legend className="muted">Who works</legend>
        {crew.map((user) => (
          <label key={user.id} style={{ display: 'block' }}>
            <input type="checkbox" checked={chosen.includes(user.id)} onChange={() => toggle(user.id)} /> {user.name}
            {user.available ? '' : ' (off)'}
          </label>
        ))}
      </fieldset>
      <IonButton
        fill="outline"
        onClick={() =>
          act(
            { type: 'assignFollowUp', jobId: job.id, date, userIds: chosen, targetQuantity: Number(quantity) || 0 },
            'Follow-up work assigned.',
          )
        }
      >
        Assign follow-up
      </IonButton>
    </div>
  );
};

/** Final closure. Normal closure needs everything verified; closing early needs a written reason. */
export const CloseJob: React.FC<{ job: Job }> = ({ job }) => {
  const allowed = useCan('act.closeJob', job.companyId);
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState('');
  const early = job.stage === 'in_progress';
  return (
    <div data-testid="close-job">
      <h3 style={{ fontSize: '0.95rem' }}>Close the job</h3>
      <Shortfalls job={job} reason={reason} setReason={allowed && early ? setReason : undefined} />
      {allowed ? (
        <>
          <div className="fields">
            <label className="field wide">
              Closing comment
              <input type="text" value={comment} onChange={(event) => setComment(event.target.value)} />
            </label>
          </div>
          <IonButton
            color={early ? 'danger' : 'success'}
            onClick={() => act({ type: 'closeJob', jobId: job.id, comment, justification: reason }, 'Job closed.')}
          >
            {early ? 'Close early' : 'Close job'}
          </IonButton>
        </>
      ) : (
        <p className="hint">Only management closes a job.</p>
      )}
    </div>
  );
};
