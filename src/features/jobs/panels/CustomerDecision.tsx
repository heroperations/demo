import { IonButton } from '@ionic/react';
import { useState } from 'react';

import { money } from '../../../domain/format';
import type { Job } from '../../../domain/types';
import { useCan, useData, useHerOpsStore } from '../../../stores/useHerOpsStore';
import { NeedsRole, Panel } from '../../shell/Common';
import { customerName } from '../../shell/names';

import { decide } from './customer';

/** The customer's answer to the approved price. Simulated: nothing is sent to anyone. */
export const CustomerPrice: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const seesMoney = useCan('data.finance', job.companyId);
  return (
    <>
      <span className="sim">Simulated · nothing is sent</span>
      {seesMoney && <p className="m-total">{money(job.estimate!.totalCents)}</p>}
      <p>
        Has {customerName(data, job)} accepted revision {job.revision} of this price? Work is not scheduled until they
        do.
      </p>
    </>
  );
};

export const AcceptancePanel: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const [note, setNote] = useState('');
  return (
    <Panel title="Customer acceptance" action testId="acceptance">
      <CustomerPrice job={job} />
      {role === 'owner' ? (
        <>
          <div className="fields">
            <label className="field wide">
              Note (required if the customer declines)
              <input type="text" value={note} onChange={(event) => setNote(event.target.value)} />
            </label>
          </div>
          <div className="buttons pinned">
            <IonButton color="success" onClick={() => decide(job, true, note)}>
              Record acceptance
            </IonButton>
            <IonButton color="danger" fill="outline" onClick={() => decide(job, false, note)}>
              Customer declined
            </IonButton>
          </div>
        </>
      ) : (
        <NeedsRole roles={['owner']} what="Recording the customer's answer" />
      )}
    </Panel>
  );
};
