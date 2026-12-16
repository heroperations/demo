import { IonButton } from '@ionic/react';
import { Link } from 'react-router-dom';

import { SCENARIO_JOB_ID } from '../../data/requests';
import { hasScenarioJob } from '../../data/seed';
import { dateTime } from '../../domain/format';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { Page, Panel } from '../shell/Common';
import { customerName } from '../shell/names';
import { notify } from '../shell/ui';

const InboxPage: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const simulateRequest = useHerOpsStore((state) => state.simulateRequest);
  const requests = [...data.jobs].sort((a, b) => b.request.receivedAt.localeCompare(a.request.receivedAt));
  return (
    <Page title="AI inbox" lede="Customer requests, their analysis status and what is still missing.">
      {!hasScenarioJob(data) && (
        <Panel>
          <IonButton
            onClick={() => {
              simulateRequest();
              notify(`Request ${SCENARIO_JOB_ID.replace('job-', 'REQ-')} arrived (simulated email).`);
            }}
          >
            Simulate incoming request
          </IonButton>
        </Panel>
      )}
      <Panel>
        <ul className="rows">
          {requests.map((job) => (
            <li key={job.id}>
              <Link className="row" to={`/app/jobs/${job.id}`}>
                <div>
                  <strong>{job.request.subject}</strong>
                  <small>
                    {customerName(data, job)} · {dateTime(job.request.receivedAt)}
                  </small>
                  <small className="preview">{job.request.body.split('\n\n')[1]}</small>
                  <small>
                    {job.request.missing.length > 0 ? `Missing: ${job.request.missing.join(', ')}` : 'Nothing missing'}
                  </small>
                </div>
                <span className={job.analysis ? 'badge ok' : 'badge info'}>{job.analysis ? 'Analyzed' : 'New'}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </Page>
  );
};

export default InboxPage;
