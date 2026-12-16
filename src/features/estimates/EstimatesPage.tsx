import { Link } from 'react-router-dom';

import { PERSONA } from '../../data/catalog';
import { dateTime, money } from '../../domain/format';
import { visibleJobs } from '../../domain/permissions';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { Page, Panel, StageBadge } from '../shell/Common';
import { customerName, userName } from '../shell/names';

const EstimatesPage: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const jobs = visibleJobs(data.jobs, PERSONA[role], role).filter((job) => job.estimate);
  return (
    <Page title="Estimates" lede="Current price, cost breakdown and every revision.">
      {jobs.length === 0 && <p className="muted">No estimates yet.</p>}
      {[...jobs].reverse().map((job) => (
        <Panel key={job.id} title={`${job.number} · ${job.title}`}>
          <p>
            <StageBadge stage={job.stage} /> <strong>{money(job.estimate!.totalCents)}</strong>
          </p>
          <p className="muted">{customerName(data, job)}</p>
          <details>
            <summary style={{ minHeight: 36, cursor: 'pointer' }}>Breakdown and revision history</summary>
            <table className="lines">
              <tbody>
                {job.estimate!.lines.map((line) => (
                  <tr key={line.key}>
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
          <p>
            <Link to={`/app/jobs/${job.id}`}>Open estimate</Link>
          </p>
        </Panel>
      ))}
    </Page>
  );
};

export default EstimatesPage;
