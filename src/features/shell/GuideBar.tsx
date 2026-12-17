import { useLocation, useNavigate } from 'react-router-dom';

import { SCENARIO_JOB_ID } from '../../data/requests';
import { ROLE_LABEL } from '../../domain/permissions';
import { nextStep, STAGE_INFO, STAGES, stageIndex } from '../../domain/stages';
import type { Job } from '../../domain/types';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

import { clearNotice, notify } from './ui';

/** Demonstration controls that stand in for days passing on site. No worker has these. */
export const ShiftControls: React.FC<{ job: Job }> = ({ job }) => {
  const { data, advance, finishShifts } = useHerOpsStore();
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
      {job.stage === 'in_progress' && (
        <button
          type="button"
          className="guide-button"
          onClick={() => {
            finishShifts(job.id);
            notify('Remaining shifts clocked and reported, ready for the Foreman to verify (simulated days).');
          }}
        >
          Demo: finish shifts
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

  const info = STAGE_INFO[job.stage];
  return (
    <div className="guide" data-testid="guide">
      <strong>
        {job.number} · step {stageIndex(job.stage) + 1} of {STAGES.length}
      </strong>
      <span className="guide-next">
        {nextStep(job)}
        {info.role ? ` (${ROLE_LABEL[info.role]})` : ''}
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
      {info.role && info.role !== role && (
        <button
          type="button"
          className="guide-button"
          onClick={() => {
            clearNotice();
            setRole(info.role!);
          }}
        >
          Continue as {ROLE_LABEL[info.role]}
        </button>
      )}
      {pathname !== path && (
        <button type="button" className="guide-button primary" onClick={() => navigate(path)}>
          Go to job
        </button>
      )}
    </div>
  );
};

export default GuideBar;
