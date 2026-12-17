import { Link } from 'react-router-dom';

import { bidsFor, canOutsource, subcontractorOf } from '../../../domain/subcontractors';
import type { Job } from '../../../domain/types';
import { useCan, useData } from '../../../stores/useHerOpsStore';
import { Panel } from '../../shell/Common';

/** Who will do the work when it is outside the company, and the way to compare bids before it is sent. */
export const OutsourcePanel: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const decide = useCan('act.subcontract', job.companyId);
  const company = subcontractorOf(data, job);
  if (company) {
    return (
      <Panel title="Subcontractor" testId="outsourced">
        <p>
          {company.name} will do this work with its own crew, trucks and equipment. The Foreman verifies every report
          before the job can close.
        </p>
      </Panel>
    );
  }
  if (!decide || !canOutsource(job)) return null;
  return (
    <Panel title="Subcontractor option" testId="outsource-option">
      <p className="muted">
        {bidsFor(data, job.id).length > 0
          ? 'Bids are in. Choose one, or schedule your own crew.'
          : 'Ask two fictional companies for simulated bids, or schedule your own crew.'}
      </p>
      <Link to="/app/subcontractors">Compare subcontractor bids</Link>
    </Panel>
  );
};
