import { IonButton } from '@ionic/react';
import { useState, type ReactNode } from 'react';

import { draftReply, type Finding, findings, gapsIn } from '../../../domain/extract';
import type { Job } from '../../../domain/types';
import { useHerOpsStore } from '../../../stores/useHerOpsStore';
import { userName } from '../../shell/names';
import { act } from '../../shell/ui';

/** The email with every phrase the reader relied on marked in place. */
function highlighted(body: string, found: Finding[]): ReactNode[] {
  const spans = [...new Set(found.map((item) => item.quote))]
    .map((quote) => ({ start: body.indexOf(quote), end: body.indexOf(quote) + quote.length }))
    .filter((span) => span.start >= 0)
    .sort((a, b) => a.start - b.start);
  const parts: ReactNode[] = [];
  let at = 0;
  for (const span of spans) {
    if (span.start < at) continue;
    parts.push(body.slice(at, span.start), <mark key={span.start}>{body.slice(span.start, span.end)}</mark>);
    at = span.end;
  }
  return [...parts, body.slice(at)];
}

const Reply: React.FC<{ job: Job; gaps: string[] }> = ({ job, gaps }) => {
  const role = useHerOpsStore((state) => state.role);
  const data = useHerOpsStore((state) => state.data);
  const contact = job.request.from.split(' <')[0];
  const [text, setText] = useState(() => draftReply(contact, job.request.subject, gaps));
  if (job.reply) {
    return (
      <p className="advice">
        <strong>Reply approved by {userName(data, job.reply.byId)}</strong>
        <span>Sending is simulated. Nothing left this browser.</span>
      </p>
    );
  }
  if (gaps.length === 0 || (role !== 'owner' && role !== 'foreman')) return null;
  return (
    <details className="reply">
      <summary>Drafted reply asking for the {gaps.length} missing items</summary>
      <label className="field">
        Edit before approving
        <textarea rows={9} value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <IonButton
        className="small"
        onClick={() => act({ type: 'approveReply', jobId: job.id, text }, 'Reply approved (simulated send).')}
      >
        Approve reply
      </IonButton>
    </details>
  );
};

/** What arrived, what was read out of it, and what it leaves unanswered. */
const Reader: React.FC<{ job: Job }> = ({ job }) => {
  const found = findings(job.request.body);
  const gaps = gapsIn(job.request.body);
  return (
    <section className="panel" data-testid="reader">
      <h2>Read from the customer&rsquo;s email</h2>
      <span className="sim">Simulated AI · advisory only</span>
      <div className="reader">
        <div>
          <p className="muted">
            From {job.request.from}
            <br />
            <strong>{job.request.subject}</strong>
          </p>
          <div className="email">{highlighted(job.request.body, found)}</div>
        </div>
        <div>
          <dl className="found">
            {found.map((item) => (
              <div key={`${item.field}-${item.value}`}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>
          {gaps.length > 0 && (
            <div className="warning">
              <strong>Not in the email</strong>
              <ul>
                {gaps.map((gap) => (
                  <li key={gap}>
                    {gap}
                    {gap.startsWith('Utility') && job.locate ? ` (since confirmed, ticket ${job.locate.ticket})` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Reply job={job} gaps={gaps} />
        </div>
      </div>
    </section>
  );
};

export default Reader;
