import { day, plural } from '../../../domain/format';
import { activeAssignment, quotaOf } from '../../../domain/quota';
import type { Job } from '../../../domain/types';
import { hoursOnDay } from '../../../domain/work';
import { useActorId, useData } from '../../../stores/useHerOpsStore';
import { userName } from '../../shell/names';

/**
 * What the employee must do today, before anything else: whose assignment, for which working day, the quota,
 * what is done and what is left. History lives elsewhere, collapsed.
 */
export const QuotaCard: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const me = useActorId();
  const assignment = activeAssignment(data, job, me);
  if (!assignment) return null;
  const quota = quotaOf(data, assignment, job);
  const today = data.now.slice(0, 10);
  const counted = assignment.unit === 'loads';
  const hours = hoursOnDay(data, job.id, me, assignment.date);
  const photos = job.evidence.filter((item) => item.byId === me && item.at.slice(0, 10) === assignment.date).length;
  const when =
    assignment.date === today
      ? "Today's assignment"
      : assignment.date > today
        ? `Assignment for ${day(assignment.date)}`
        : `Assignment from ${day(assignment.date)}`;
  return (
    <section className="quota" data-testid="quota" aria-label="Your quota">
      <p className="quota-eyebrow">{when}</p>
      <h2>{userName(data, me)}</h2>
      {assignment.date !== today && (
        <p className="quota-date" data-testid="quota-date">
          Working day {day(assignment.date)}. The demo clock reads {day(today)}.
        </p>
      )}
      {counted ? (
        <dl className="quota-figures">
          <div>
            <dt>Assigned</dt>
            <dd>{quota.assigned}</dd>
            <small>loads</small>
          </div>
          <div>
            <dt>Completed</dt>
            <dd data-testid="quota-completed">{quota.completed}</dd>
            <small>
              {quota.report ? (quota.report.status === 'verified' ? 'verified' : 'reported') : 'not reported'}
            </small>
          </div>
          <div>
            <dt>Remaining</dt>
            <dd data-testid="quota-remaining">{quota.remaining}</dd>
            <small>loads</small>
          </div>
        </dl>
      ) : (
        <p className="quota-tasks">{quota.percent}% of the required tasks are done.</p>
      )}
      <div className="quota-bar" role="img" aria-label={`${quota.percent}% completed`}>
        <span style={{ width: `${Math.min(100, quota.percent)}%` }} />
      </div>
      <p className="quota-percent">{quota.percent}% of your assigned work completed</p>
      <p className="quota-meta">
        Hours worked {hours} h · Photo evidence {photos === 0 ? 'none yet' : plural(photos, 'photo')}
      </p>
    </section>
  );
};
