import { Link } from 'react-router-dom';

import { dateTime, money } from '../../domain/format';
import { visibleJobs } from '../../domain/permissions';
import { useActorId, useHerOpsStore } from '../../stores/useHerOpsStore';
import { Page, Panel, StageBadge } from '../shell/Common';
import { customerName, userName } from '../shell/names';

const EstimatesPage: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const me = useActorId();
  const jobs = visibleJobs(data.jobs, me, role).filter((job) => job.estimate);
  return (
    <Page title="Estimates" lede="Current price, cost breakdown and every revision.">
      {jobs.length === 0 && <p className="muted">No estimates yet.</p>}
      {jobs.length > 0 && (
        <Panel>
          <ul className="rows">
            {[...jobs].reverse().map((job) => (
              <li key={job.id} className="estimate-item">
                <Link className="row" to={`/app/jobs/${job.id}`}>
                  <div>
                    <strong>
                      {job.number} · {job.title}
                    </strong>
                    <small>
                      {customerName(data, job)} · revision {job.revision}
                    </small>
                  </div>
                  <StageBadge stage={job.stage} />
                  <strong className="amount">{money(job.estimate!.totalCents)}</strong>
                </Link>
                <details>
                  <summary>Breakdown and revision history</summary>
                  <table className="lines">
                    <tbody>
                      {job.estimate!.lines.map((line, index) => (
                        <tr key={`${line.key}-${index}`}>
                          <td>{line.label}</td>
                          <td>{money(line.amountCents)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <ul className="rows">
                    {job.revisions.map((item) => (
                      <li key={item.revision}>
                        <div className="row">
                          <div>
                            Revision {item.revision} · {item.reason}
                            <small>
                              {userName(data, item.byId)} · {dateTime(item.at)}
                            </small>
                          </div>
                          <strong>{money(item.totalCents)}</strong>
                        </div>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </Page>
  );
};

export default EstimatesPage;
