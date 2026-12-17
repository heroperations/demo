import { IonButton } from '@ionic/react';
import { Link } from 'react-router-dom';

import { money } from '../../domain/format';
import { bidsFor, canOutsource, subcontractorOf } from '../../domain/subcontractors';
import type { Job } from '../../domain/types';
import { useCan, useData } from '../../stores/useHerOpsStore';
import { Page, Panel, StageBadge } from '../shell/Common';
import { userName } from '../shell/names';
import { act } from '../shell/ui';

const BidTable: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const decide = useCan('act.subcontract', job.companyId);
  const seesMoney = useCan('data.finance', job.companyId);
  const bids = bidsFor(data, job.id);
  const internal = job.estimate?.totalCents ?? 0;
  if (bids.length === 0) {
    return (
      <IonButton
        fill="outline"
        disabled={!decide}
        onClick={() => act({ type: 'requestBids', jobId: job.id }, 'Simulated bids received from two companies.')}
      >
        Request bids for {job.number}
      </IonButton>
    );
  }
  return (
    <ul className="rows" data-testid={`bids-${job.id}`}>
      {bids.map((bid) => {
        const company = data.subcontractors.find((item) => item.id === bid.subcontractorId);
        const diff = internal ? Math.round(((bid.priceCents - internal) / internal) * 100) : 0;
        return (
          <li key={bid.id}>
            <div className="row">
              <div>
                <strong>{company?.name}</strong>
                <small>
                  {bid.days} {bid.days === 1 ? 'day' : 'days'} · {bid.trucks} trucks · Simulated bid
                  {seesMoney && ` · ${diff <= 0 ? `${-diff}% below` : `${diff}% above`} the internal estimate`}
                </small>
                <small>{bid.note}</small>
              </div>
              <div className="actions">
                {seesMoney && <strong>{money(bid.priceCents)}</strong>}
                <IonButton
                  fill="outline"
                  className="small"
                  disabled={!decide || bid.status !== 'open'}
                  onClick={() =>
                    act(
                      { type: 'selectBid', jobId: job.id, bidId: bid.id },
                      `${company?.name} selected for ${job.number}.`,
                    )
                  }
                >
                  {bid.status === 'declined' ? 'Declined' : `Select ${company?.name}`}
                </IonButton>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
};

const SubcontractorsPage: React.FC = () => {
  const data = useData();
  const open = data.jobs.filter((job) => canOutsource(job) && !job.outsourced);
  const given = data.jobs.filter((job) => job.outsourced);
  return (
    <Page
      title="Subcontractors"
      lede="Two fictional outside companies. Bids are simulated; nothing is sent and nothing is paid here."
    >
      <Panel title="Companies">
        <ul className="rows">
          {data.subcontractors.map((company) => (
            <li key={company.id}>
              <div className="row">
                <div>
                  <strong>{company.name}</strong>
                  <small>
                    {company.trade} · Crew: {company.crewIds.map((id) => userName(data, id)).join(', ')}
                  </small>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Work you can send out" testId="outsourcing-open">
        {open.length === 0 && (
          <p className="muted">Work appears here once it is priced and approved and before it is dispatched.</p>
        )}
        {open.map((job) => (
          <section key={job.id}>
            <h3>
              {job.number} · {job.title}
            </h3>
            <BidTable job={job} />
          </section>
        ))}
      </Panel>
      <Panel title="Given to subcontractors" testId="outsourcing-given">
        {given.length === 0 && <p className="muted">Nothing has been given to a subcontractor yet.</p>}
        <ul className="rows">
          {given.map((job) => (
            <li key={job.id}>
              <div className="row">
                <div>
                  <Link to={`/app/jobs/${job.id}`}>
                    {job.number} · {job.title}
                  </Link>
                  <small>
                    {subcontractorOf(data, job)?.name}. The Foreman still verifies every report before closure.
                  </small>
                </div>
                <StageBadge stage={job.stage} />
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </Page>
  );
};

export default SubcontractorsPage;
