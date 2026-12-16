import { IonButton } from '@ionic/react';

import { money } from '../../domain/format';
import type { Job } from '../../domain/types';
import { Facts } from '../../features/shell/Common';
import { customerName } from '../../features/shell/names';
import { act } from '../../features/shell/ui';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

import { JobFrame } from './JobFrame';
import { ContinueAs, Step, Waiting } from './common';

export const CompletedStep: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const data = useHerOpsStore((state) => state.data);
  return (
    <JobFrame
      job={job}
      footer={
        role === 'accounting' ? (
          <IonButton
            expand="block"
            onClick={() => act({ type: 'prepareInvoice', jobId: job.id }, 'Draft invoice prepared.')}
          >
            Prepare invoice
          </IonButton>
        ) : (
          <ContinueAs role="accounting" />
        )
      }
    >
      <Step title="Ready to invoice">
        <p className="m-total">{money(job.estimate!.totalCents)}</p>
        <Facts items={[['Bill to', customerName(data, job)]]} />
        <p className="muted">Completion is approved. The invoice bills the approved estimate.</p>
        {job.completion?.override && (
          <p className="warning">Shortfall accepted by the Owner: {job.completion.override}</p>
        )}
        {role !== 'accounting' && <Waiting role="accounting" />}
      </Step>
    </JobFrame>
  );
};

export const InvoiceStep: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  const data = useHerOpsStore((state) => state.data);
  const invoice = data.invoices.find((item) => item.jobId === job.id)!;
  const released = invoice.status === 'released';
  return (
    <JobFrame
      job={job}
      footer={
        released ? undefined : role === 'owner' ? (
          <IonButton
            expand="block"
            color="success"
            onClick={() => act({ type: 'releaseInvoice', invoiceId: invoice.id }, 'Invoice released (simulated).')}
          >
            Authorize and release
          </IonButton>
        ) : (
          <ContinueAs role="owner" />
        )
      }
    >
      <Step title={`Invoice ${invoice.number}`} testId="invoice">
        <span className={released ? 'badge ok' : 'badge warn'}>{released ? 'Released' : 'Draft'}</span>
        <p className="m-total" data-testid="invoice-total">
          {money(invoice.totalCents)}
        </p>
        <Facts items={[['Bill to', customerName(data, job)]]} />
        {released ? (
          <p className="muted">Released and cannot be released again. Nothing was sent or charged.</p>
        ) : (
          role !== 'owner' && <Waiting role="owner" />
        )}
      </Step>
    </JobFrame>
  );
};
