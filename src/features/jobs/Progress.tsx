import { STAGE_INFO, STAGES, stageIndex } from '../../domain/stages';
import type { Stage } from '../../domain/types';

const PHASES: { label: string; stages: Stage[] }[] = [
  { label: 'Request', stages: ['received', 'analyzed'] },
  { label: 'Price', stages: ['estimated', 'pricing', 'owner_review'] },
  { label: 'Plan', stages: ['approved', 'scheduled'] },
  { label: 'Field', stages: ['dispatched', 'in_progress', 'submitted'] },
  { label: 'Bill', stages: ['completed', 'invoiced', 'released'] },
];

/** Five phases a viewer can read at a glance, with the exact step named underneath. */
const Progress: React.FC<{ stage: Stage }> = ({ stage }) => {
  const index = stageIndex(stage);
  return (
    <div className="progress">
      <ol aria-label="Workflow progress">
        {PHASES.map((phase) => {
          const done = phase.stages.filter((item) => stageIndex(item) < index).length;
          const current = phase.stages.includes(stage);
          // The last stage counts as finished once reached.
          const filled = stage === 'released' && current ? 1 : (done + (current ? 0.5 : 0)) / phase.stages.length;
          return (
            <li
              key={phase.label}
              className={current ? 'current' : undefined}
              aria-current={current ? 'step' : undefined}
            >
              <span className="track">
                <span style={{ width: `${filled * 100}%` }} />
              </span>
              {phase.label}
            </li>
          );
        })}
      </ol>
      <p>
        Step {index + 1} of {STAGES.length} · <strong>{STAGE_INFO[stage].label}</strong>
      </p>
    </div>
  );
};

export default Progress;
