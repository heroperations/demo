import { IonButton } from '@ionic/react';

import { COMPANY } from '../../data/catalog';
import { dateTime, money } from '../../domain/format';
import type { Invoice } from '../../domain/types';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { Facts, NeedsRole, Panel } from '../shell/Common';
import { customerName, userName } from '../shell/names';
import { act } from '../shell/ui';

const InvoiceView: React.FC<{ invoice: Invoice; action?: boolean }> = ({ invoice, action }) => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const job = data.jobs.find((item) => item.id === invoice.jobId)!;
  const released = invoice.status === 'released';
  return (
    <Panel title={`Invoice ${invoice.number}`} action={action} testId="invoice">
      <span className={released ? 'badge ok' : 'badge warn'}>{released ? 'Released' : 'Draft'}</span>
      <p className="muted">{COMPANY} (fictional)</p>
      <Facts
        items={[
          ['Bill to', customerName(data, job)],
          ['Job', `${job.number} · ${job.title}`],
          ['Site', job.address],
          ['Prepared', `${userName(data, invoice.preparedById)}, ${dateTime(invoice.preparedAt)}`],
          [
            'Released',
            released ? `${userName(data, invoice.releasedById!)}, ${dateTime(invoice.releasedAt!)}` : 'Not released',
          ],
        ]}
      />
      <table className="lines">
        <tbody>
          {invoice.lines.map((line) => (
            <tr key={line.label}>
              <td>{line.label}</td>
              <td>{money(line.amountCents)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Total due</td>
            <td data-testid="invoice-total">{money(invoice.totalCents)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="hint">
        Line amounts include the approved contingency and margin. Demonstration invoice: releasing it sends nothing and
        takes no payment.
      </p>
      {released ? (
        <p className="hint">This invoice is released and cannot be released again.</p>
      ) : role === 'owner' ? (
        <IonButton
          color="success"
          onClick={() => act({ type: 'releaseInvoice', invoiceId: invoice.id }, 'Invoice released (simulated).')}
        >
          Authorize and release
        </IonButton>
      ) : (
        <>
          <IonButton disabled>Authorize and release</IonButton>
          <NeedsRole roles={['owner']} what="Releasing an invoice" />
        </>
      )}
    </Panel>
  );
};

export default InvoiceView;
