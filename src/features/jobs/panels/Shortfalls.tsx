import { MIN_HOURS_SHARE, shortfalls } from '../../../domain/completion';
import type { Job } from '../../../domain/types';
import { useData, useHerOpsStore } from '../../../stores/useHerOpsStore';

/** What is still outstanding or off. With `setReason`, the Owner can give a reason to close the job early. */
export const Shortfalls: React.FC<{ job: Job; reason?: string; setReason?: (reason: string) => void }> = ({
  job,
  reason,
  setReason,
}) => {
  const data = useData();
  const role = useHerOpsStore((state) => state.role);
  const short = shortfalls(data, job);
  if (short.length === 0) return <p className="muted">All approved work is verified.</p>;
  return (
    <div className="warning" data-testid="shortfalls">
      <strong>Work is outstanding or below the estimate</strong>
      <ul style={{ margin: '4px 0', paddingLeft: 18 }}>
        {short.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="hint">
        Demonstration assumption: under {MIN_HOURS_SHARE * 100}% of estimated hours counts as incomplete.
      </p>
      {role !== 'owner' && <p>Management can schedule the rest or close the job early with a reason.</p>}
      {role === 'owner' && setReason && (
        <label className="field">
          Reason for closing early
          <input type="text" value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
      )}
    </div>
  );
};
