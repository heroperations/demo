import { MIN_HOURS_SHARE, shortfalls } from '../../../domain/completion';
import type { Job } from '../../../domain/types';
import { useHerOpsStore } from '../../../stores/useHerOpsStore';

/** What the field record is missing. With `setReason`, the Owner can give a reason here to accept it anyway. */
export const Shortfalls: React.FC<{ job: Job; reason?: string; setReason?: (reason: string) => void }> = ({
  job,
  reason,
  setReason,
}) => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const short = shortfalls(data, job);
  if (short.length === 0) return <p className="muted">Recorded work covers the approved scope.</p>;
  return (
    <div className="warning" data-testid="shortfalls">
      <strong>The record falls short of the approved work</strong>
      <ul style={{ margin: '4px 0', paddingLeft: 18 }}>
        {short.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="hint">
        Demonstration assumption: under {MIN_HOURS_SHARE * 100}% of estimated hours counts as incomplete.
      </p>
      {role !== 'owner' && <p>Return the work, or ask the Owner to accept the shortfall.</p>}
      {role === 'owner' && setReason && (
        <label className="field">
          Reason for accepting the shortfall
          <input type="text" value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
      )}
    </div>
  );
};
