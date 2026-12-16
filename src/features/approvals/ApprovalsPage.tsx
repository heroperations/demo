import { Link } from 'react-router-dom';

import { dateTime } from '../../domain/format';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { JobRows, Page, Panel } from '../shell/Common';
import { userName } from '../shell/names';

const ApprovalsPage: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const history = data.jobs
    .flatMap((job) =>
      [
        job.foremanApproval && { job, kind: 'Foreman', ...job.foremanApproval },
        job.ownerApproval && { job, kind: 'Management', ...job.ownerApproval },
      ].filter((item) => item !== undefined),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  const queues = [
    { title: 'Waiting for Foreman', stage: 'estimated', mine: role === 'foreman' },
    { title: 'Waiting for management', stage: 'owner_review', mine: role === 'owner' },
  ].sort((a, b) => Number(b.mine) - Number(a.mine));

  return (
    <Page title="Approvals" lede="Foreman first, then management, always on the current revision.">
      <div className="cols">
        {queues.map((queue) => (
          <Panel key={queue.stage} title={queue.title} action={queue.mine}>
            <JobRows jobs={data.jobs.filter((job) => job.stage === queue.stage)} empty="Nothing is waiting." />
          </Panel>
        ))}
      </div>
      <Panel title="Approval history (current approvals)">
        <ul className="rows">
          {history.map((item) => (
            <li key={`${item.job.id}-${item.kind}`}>
              <Link className="row" to={`/app/jobs/${item.job.id}`}>
                <div>
                  {item.job.number} · {item.kind} approval
                  <small>
                    {userName(data, item.byId)} · revision {item.revision} · {dateTime(item.at)}
                  </small>
                </div>
                <span className="badge ok">Approved</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="hint">Withdrawn and returned approvals stay in each job&rsquo;s audit history.</p>
      </Panel>
    </Page>
  );
};

export default ApprovalsPage;
