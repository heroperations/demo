import { useLocation, useNavigate } from 'react-router-dom';

import { SCENARIO_JOB_ID } from '../../data/requests';
import { guideFor } from '../../domain/guide';
import { ROLE_LABEL } from '../../domain/permissions';
import { STAGES, stageIndex } from '../../domain/stages';
import type { Job } from '../../domain/types';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

import { clearNotice } from './ui';

/** Demonstration controls that stand in for days passing on site. No worker has these. */
export const ShiftControls: React.FC<{ job: Job }> = ({ job }) => {
  const { data, advance } = useHerOpsStore();
  if (!job.schedule || (job.stage !== 'dispatched' && job.stage !== 'in_progress')) return null;
  const start = `${job.schedule.date}T13:00:00.000Z`;
  const working = data.timeEntries.some((entry) => entry.jobId === job.id && !entry.clockOut);
  return (
    <>
      {data.now < start && (
        <button
          type="button"
          className="guide-button"
          onClick={() => advance(Math.ceil((Date.parse(start) - Date.parse(data.now)) / 60_000))}
        >
          Demo: go to work day
        </button>
      )}
      {working && (
        <button type="button" className="guide-button" onClick={() => advance(240)}>
          Demo: +4 hours
        </button>
      )}
    </>
  );
};

/** Always shows where the guided scenario stands. It never acts or grants approval by itself. */
const GuideBar: React.FC = () => {
  const { data, role, setRole, simulateRequest, reset } = useHerOpsStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const job = data.jobs.find((item) => item.id === SCENARIO_JOB_ID);
  const path = `/app/jobs/${SCENARIO_JOB_ID}`;

  if (!job) {
    return (
      <div className="guide" data-testid="guide">
        <strong>Demo mode</strong>
        <span>Follow one excavation job from email to invoice.</span>
        <span className="spacer" />
        <button
          type="button"
          className="guide-button primary"
          onClick={() => {
            simulateRequest();
            navigate(path);
          }}
        >
          Start guided demo
        </button>
      </div>
    );
  }

  const step = guideFor(data, job);
  return (
    <div className="guide" data-testid="guide">
      <strong>
        {job.number} · step {stageIndex(job.stage) + 1} of {STAGES.length}
      </strong>
      <span className="guide-next">
        {step.text}
        {step.role ? ` (${ROLE_LABEL[step.role]})` : ''}
        {step.why && <small className="guide-why">{step.why}</small>}
      </span>
      <span className="spacer" />
      <ShiftControls job={job} />
      {job.stage === 'released' && (
        <button
          type="button"
          className="guide-button"
          onClick={() => {
            reset();
            simulateRequest();
            navigate(path);
          }}
        >
          Start again
        </button>
      )}
      {/* One next action: take over the role that has the step, else return to the job. */}
      {step.role && step.role !== role ? (
        <button
          type="button"
          className="guide-button primary"
          onClick={() => {
            clearNotice();
            setRole(step.role!);
            if (pathname !== path) navigate(path);
          }}
        >
          Continue as {ROLE_LABEL[step.role]}
        </button>
      ) : (
        pathname !== path && (
          <button type="button" className="guide-button primary" onClick={() => navigate(path)}>
            Go to job
          </button>
        )
      )}
    </div>
  );
};

export default GuideBar;
