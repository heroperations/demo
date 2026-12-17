import { IonButton } from '@ionic/react';

import { checklistProgress, unlinkedEvidence } from '../../../domain/checklist';
import type { Job } from '../../../domain/types';
import { useCan } from '../../../stores/useHerOpsStore';
import { act } from '../../shell/ui';

/** The crew's checklist. Progress is calculated from it, never typed in. */
export const Checklist: React.FC<{ job: Job; editable?: boolean }> = ({ job, editable = true }) => {
  const spare = unlinkedEvidence(job).length;
  const inspector = useCan('act.completionReview', job.companyId);
  return (
    <div data-testid="checklist">
      <h3 style={{ fontSize: '0.95rem' }}>
        Checklist · <span data-testid="progress">{checklistProgress(job)}%</span> complete
      </h3>
      <ul className="rows">
        {job.checklist.map((item) => (
          <li key={item.id}>
            <div className="row">
              <div>
                <strong>{item.label}</strong>
                <small>
                  {item.done
                    ? `Done${item.kind === 'evidence' ? ' · photo attached' : ''}`
                    : item.kind === 'evidence' && spare === 0
                      ? 'Add a photo below first'
                      : item.required
                        ? 'Required'
                        : 'Optional'}
                </small>
              </div>
              {editable &&
                item.kind === 'inspection' &&
                (inspector && !item.done ? (
                  <IonButton
                    fill="outline"
                    className="small"
                    aria-label={`Complete: ${item.label}`}
                    onClick={() =>
                      act({ type: 'completeInspection', jobId: job.id, itemId: item.id }, 'Inspection item complete.')
                    }
                  >
                    Complete
                  </IonButton>
                ) : (
                  <small>{item.done ? 'Inspected' : 'Foreman inspects'}</small>
                ))}
              {editable &&
                item.kind !== 'inspection' &&
                (item.done ? (
                  <IonButton
                    fill="clear"
                    className="small"
                    aria-label={`Reopen: ${item.label}`}
                    onClick={() =>
                      act({ type: 'reopenChecklistItem', jobId: job.id, itemId: item.id }, 'Item reopened.')
                    }
                  >
                    Reopen
                  </IonButton>
                ) : (
                  <IonButton
                    fill="outline"
                    className="small"
                    aria-label={`Mark done: ${item.label}`}
                    disabled={item.kind === 'evidence' && spare === 0}
                    onClick={() =>
                      act({ type: 'completeChecklistItem', jobId: job.id, itemId: item.id }, 'Item marked done.')
                    }
                  >
                    Mark done
                  </IonButton>
                ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
