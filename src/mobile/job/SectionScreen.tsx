import { IonButton, IonPage, useIonRouter } from '@ionic/react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { dateTime, money } from '../../domain/format';
import { stageIndex } from '../../domain/stages';
import type { Job } from '../../domain/types';
import InvoiceView from '../../features/invoicing/InvoiceView';
import { Activity, AssignedResources } from '../../features/jobs/JobPage';
import ValueSummary from '../../features/jobs/ValueSummary';
import { ApprovalStamps, EstimateView } from '../../features/jobs/panels/EstimatePanels';
import { CostComparison, TimeEntries } from '../../features/jobs/panels/FieldPanels';
import { EvidenceList } from '../../features/jobs/panels/InspectionPanel';
import { ProjectPanel } from '../../features/jobs/panels/ProjectPanel';
import Reader from '../../features/jobs/panels/Reader';
import { AnalysisPanel, RequestEmail } from '../../features/jobs/panels/RequestPanels';
import { SchedulePanel } from '../../features/jobs/panels/SchedulePanels';
import { Panel } from '../../features/shell/Common';
import { userName } from '../../features/shell/names';
import { act } from '../../features/shell/ui';
import { useActorId, useData, useHerOpsStore } from '../../stores/useHerOpsStore';
import { MobileScreen } from '../MobileScreen';
import { jobPath } from '../ui';

import { WithJob } from './JobScreen';
import { sectionsFor, type SectionKey } from './sections';

/** Reopening a dispatched job releases the crew, so it sits with the schedule and asks why. */
const Revision: React.FC<{ job: Job }> = ({ job }) => {
  const [reason, setReason] = useState('');
  return (
    <Panel title="Change scope or price">
      <label className="field">
        Reason for revision
        <input type="text" value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      <IonButton
        color="danger"
        fill="outline"
        onClick={() => act({ type: 'openRevision', jobId: job.id, reason }, 'Revision opened. Crew released.')}
      >
        Open revision
      </IonButton>
    </Panel>
  );
};

const Body: React.FC<{ job: Job; section: SectionKey }> = ({ job, section }) => {
  const data = useData();
  const role = useHerOpsStore((state) => state.role);
  const me = useActorId();
  const router = useIonRouter();
  const index = stageIndex(job.stage);
  const planner = role === 'owner' || role === 'foreman';
  const invoice = data.invoices.find((item) => item.jobId === job.id);
  const started = data.timeEntries.some((entry) => entry.jobId === job.id);

  switch (section) {
    case 'request':
      return job.analysis && planner ? <Reader job={job} /> : <RequestEmail job={job} />;
    case 'estimate':
      return (
        <>
          {role !== 'employee' && <EstimateView job={job} />}
          {job.estimate && (
            <Panel title="Approvals">
              <ApprovalStamps job={job} />
            </Panel>
          )}
          {role === 'foreman' && index >= stageIndex('estimated') && index <= stageIndex('scheduled') && (
            <IonButton expand="block" fill="outline" onClick={() => router.push(jobPath(job.id, 'inspect'))}>
              Revise inspection
            </IonButton>
          )}
          <AnalysisPanel job={job} editable={planner && index <= stageIndex('scheduled')} />
          {role !== 'employee' && job.revisions.length > 0 && (
            <Panel title="Revision history">
              <ul className="rows">
                {job.revisions.map((item) => (
                  <li key={item.revision}>
                    <div className="row">
                      <div>
                        Revision {item.revision} · {item.reason}
                        <small>
                          {userName(data, item.byId)} · {dateTime(item.at)}
                        </small>
                      </div>
                      <strong>{money(item.totalCents)}</strong>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      );
    case 'schedule':
      return (
        <>
          <AssignedResources job={job} />
          {planner && (job.stage === 'scheduled' || (job.stage === 'dispatched' && !started)) && (
            <SchedulePanel job={job} primary={false} />
          )}
          {role === 'owner' && job.stage === 'dispatched' && <Revision job={job} />}
        </>
      );
    case 'field':
      return (
        <Panel title="Field record">
          {planner && index >= stageIndex('submitted') && <CostComparison job={job} />}
          <TimeEntries job={job} userId={role === 'employee' ? me : undefined} />
          <EvidenceList job={job} />
        </Panel>
      );
    case 'invoice':
      return invoice ? <InvoiceView invoice={invoice} /> : null;
    case 'project':
      return <ProjectPanel job={job} />;
    case 'history':
      return <Activity job={job} />;
    case 'result':
      return <ValueSummary job={job} />;
  }
};

const Section: React.FC<{ job: Job }> = ({ job }) => {
  const { section = '' } = useParams();
  const role = useHerOpsStore((state) => state.role);
  const hasInvoice = useData().invoices.some((item) => item.jobId === job.id);
  const match = sectionsFor(job, role, hasInvoice).find((item) => item.key === section);
  return (
    <MobileScreen title={match?.label ?? job.number} back={jobPath(job.id)}>
      <div className="page">
        {match ? <Body job={job} section={match.key} /> : <p>There is nothing here for this role yet.</p>}
      </div>
    </MobileScreen>
  );
};

const SectionScreen: React.FC = () => (
  <IonPage>
    <WithJob>{(job) => <Section job={job} />}</WithJob>
  </IonPage>
);

export default SectionScreen;
