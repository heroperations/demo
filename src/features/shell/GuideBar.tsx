import { useLocation, useNavigate } from 'react-router-dom';

import { SCENARIO_JOB_ID } from '../../data/requests';
import { ROLE_LABEL } from '../../domain/permissions';
import { STAGE_INFO, STAGES, stageIndex } from '../../domain/stages';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

import { clearNotice } from './ui';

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
      <span>
        {info.next}
        {info.role ? ` (${ROLE_LABEL[info.role]})` : ''}
      </span>
      <span className="spacer" />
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
          Switch to {ROLE_LABEL[info.role]}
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
