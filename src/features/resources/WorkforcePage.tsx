import { Link } from 'react-router-dom';

import { RATES } from '../../domain/estimate';
import { money } from '../../domain/format';
import { ROLE_LABEL } from '../../domain/permissions';
import { actualHours } from '../../domain/reports';
import { useCan, useData } from '../../stores/useHerOpsStore';
import { Page, Panel } from '../shell/Common';

const WorkforcePage: React.FC = () => {
  const data = useData();
  const seesMoney = useCan('data.finance');
  return (
    <Page title="Workforce" lede="Who is available, where they are assigned and the hours logged.">
      <div className="cards">
        {data.users.map((user) => {
          const assigned = data.jobs.filter(
            (job) =>
              job.dispatch?.employeeIds.includes(user.id) ||
              job.dispatch?.driverIds.includes(user.id) ||
              job.dispatch?.foremanId === user.id,
          );
          const current = assigned.filter((job) => ['dispatched', 'in_progress'].includes(job.stage));
          const hours = data.timeEntries
            .filter((entry) => entry.userId === user.id)
            .map((entry) => entry.jobId)
            .filter((id, index, all) => all.indexOf(id) === index)
            .reduce((sum, jobId) => sum + actualHours(data, jobId, user.id), 0);
          const status = !user.available
            ? 'Off today'
            : current.length > 0 && user.role === 'employee'
              ? 'On a job'
              : 'Available';
          return (
            <Panel key={user.id} title={user.name}>
              <p>
                <span className={status === 'Available' ? 'badge ok' : 'badge warn'}>{status}</span>{' '}
                <span className="badge">{user.driver ? 'Driver' : ROLE_LABEL[user.role]}</span>
              </p>
              <p className="muted">
                {user.title}
                {hours > 0
                  ? ` · ${Math.round(hours * 100) / 100} hours logged${seesMoney ? ` · ${money(hours * RATES.laborCentsPerHour)} labor (illustrative)` : ''}`
                  : ''}
              </p>
              {assigned.length > 0 && (
                <details>
                  <summary>Assignments ({assigned.length})</summary>
                  <ul>
                    {assigned.map((job) => (
                      <li key={job.id}>
                        <Link to={`/app/jobs/${job.id}`}>
                          {job.number} · {job.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </Panel>
          );
        })}
      </div>
    </Page>
  );
};

export default WorkforcePage;
