import { useState } from 'react';

import { money } from '../../domain/format';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { JobRows, Page, Panel } from '../shell/Common';
import { customerName } from '../shell/names';

import InvoiceView from './InvoiceView';

const InvoicesPage: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const [selected, setSelected] = useState<string | null>(null);
  const invoice = data.invoices.find((item) => item.id === selected);
  return (
    <Page title="Invoicing" lede="Accounting prepares. The Owner releases.">
      <Panel title="Ready to invoice">
        <JobRows jobs={data.jobs.filter((job) => job.stage === 'completed')} empty="No completed jobs are waiting." />
      </Panel>
      <Panel title="Invoices">
        <ul className="rows">
          {[...data.invoices].reverse().map((item) => {
            const job = data.jobs.find((j) => j.id === item.jobId)!;
            return (
              <li key={item.id}>
                <button type="button" className="row" onClick={() => setSelected(item.id)}>
                  <div>
                    <strong>
                      {item.number} · {money(item.totalCents)}
                    </strong>
                    <small>
                      {customerName(data, job)} · {job.number}
                    </small>
                  </div>
                  <span className={item.status === 'released' ? 'badge ok' : 'badge warn'}>
                    {item.status === 'released' ? 'Released' : 'Draft'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Panel>
      {invoice && <InvoiceView invoice={invoice} action />}
    </Page>
  );
};

export default InvoicesPage;
