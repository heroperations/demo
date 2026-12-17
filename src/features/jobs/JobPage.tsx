import { IonButton } from '@ionic/react';
import { Link, useParams } from 'react-router-dom';

import { SCENARIO_JOB_ID } from '../../data/requests';
import { dateTime, day } from '../../domain/format';
import { canSee, visibleJobs } from '../../domain/permissions';
import { templateOf } from '../../domain/services';
import { awaitingCustomer, STAGE_INFO, stageIndex } from '../../domain/stages';
import { subcontractorOf } from '../../domain/subcontractors';
import type { Job } from '../../domain/types';
import { useActorId, useData, useHerOpsStore } from '../../stores/useHerOpsStore';
import { BeforeAfterPhotos, ComplimentaryDone } from '../hoa/BeforeAfter';
import { ServicePlan } from '../hoa/ServicePlan';
import InvoiceView from '../invoicing/InvoiceView';
import { NeedsRole, Page, Panel, StageBadge } from '../shell/Common';
import { customerName, userName } from '../shell/names';
import { act } from '../shell/ui';

import Progress from './Progress';
import ValueSummary from './ValueSummary';
import { AcceptancePanel } from './panels/CustomerDecision';
import { ApprovalPanel, ApprovalStamps, EstimateView } from './panels/EstimatePanels';
import { CompletionPanel, CostComparison, FieldPanel, TimeEntries } from './panels/FieldPanels';
import { EvidenceList, InspectionPanel } from './panels/InspectionPanel';
import { OutsourcePanel } from './panels/Outsource';
import { ProjectPanel } from './panels/ProjectPanel';
import Reader from './panels/Reader';
import { AnalysisPanel, AnalyzePanel, RequestEmail } from './panels/RequestPanels';
import { DispatchPanel, SchedulePanel } from './panels/SchedulePanels';

const PrepareInvoice: React.FC<{ job: Job }> = ({ job }) => {
  const role = useHerOpsStore((state) => state.role);
  return (
    <Panel title="Invoicing" action>
      <p>Completion is approved. The invoice bills the approved estimate.</p>
      <CostComparison job={job} />
      {role === 'accounting' ? (
        <IonButton onClick={() => act({ type: 'prepareInvoice', jobId: job.id }, 'Draft invoice prepared.')}>
          Prepare invoice
        </IonButton>
      ) : (
        <NeedsRole roles={['accounting']} what="Preparing an invoice" />
      )}
    </Panel>
  );
};

/** The one panel that moves this job forward from its current stage. */
const StagePanel: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const invoice = data.invoices.find((item) => item.jobId === job.id);
  const fixedPrice = templateOf(data, job).unit === 'tasks';
  const role = useHerOpsStore((state) => state.role);
  const me = useActorId();
  const officeOnly =
    (role === 'employee' && stageIndex(job.stage) >= stageIndex('submitted')) ||
    (role === 'foreman' && stageIndex(job.stage) >= stageIndex('completed'));
  if (officeOnly) {
    return (
      <Panel title={STAGE_INFO[job.stage].label} action testId="office">
        <p>The field work is in. Review and invoicing continue in the office.</p>
        {role === 'employee' && <TimeEntries job={job} userId={me} />}
        {STAGE_INFO[job.stage].role && <NeedsRole roles={[STAGE_INFO[job.stage].role!]} what="The next step" />}
      </Panel>
    );
  }
  switch (job.stage) {
    case 'received':
      return <AnalyzePanel job={job} />;
    case 'analyzed':
      return <InspectionPanel key={job.revision} job={job} primary />;
    case 'estimated':
    case 'pricing':
    case 'owner_review':
      return <ApprovalPanel key={job.stage} job={job} />;
    case 'approved':
    case 'scheduled':
      if (fixedPrice) {
        return (
          <Panel
            title={job.stage === 'approved' ? 'Schedule the service' : 'Dispatch the crew'}
            action
            testId="scheduling"
          >
            <ServicePlan job={job} />
          </Panel>
        );
      }
      return (
        <>
          <OutsourcePanel job={job} />
          {job.stage === 'scheduled' ? (
            <DispatchPanel key={job.schedule?.truckCount} job={job} />
          ) : awaitingCustomer(job) ? (
            <AcceptancePanel job={job} />
          ) : (
            <SchedulePanel job={job} primary />
          )}
        </>
      );
    case 'dispatched':
    case 'in_progress':
      return <FieldPanel job={job} />;
    case 'submitted':
      return <CompletionPanel job={job} />;
    case 'completed':
      return <PrepareInvoice job={job} />;
    default:
      if (invoice) {
        return (
          <>
            {job.householdId && (
              <Panel title="Before and after">
                <BeforeAfterPhotos job={job} />
              </Panel>
            )}
            <InvoiceView invoice={invoice} action={job.stage === 'invoiced'} />
          </>
        );
      }
      return job.servicePrice?.complimentary ? <ComplimentaryDone job={job} /> : null;
  }
};

export const Activity: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const events = data.audit.filter((event) => event.jobId === job.id);
  return (
    <Panel title="Audit history" testId="audit">
      {events.length === 0 ? (
        <p className="muted">Nothing has happened on this job yet.</p>
      ) : (
        <ul className="rows">
          {events.map((event) => (
            <li key={event.id}>
              <div className="row">
                <div>
                  {event.summary}
                  <small>
                    {userName(data, event.userId)} · {dateTime(event.at)}
                  </small>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};

export const AssignedResources: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  if (!job.dispatch) return null;
  return (
    <Panel title="Assigned resources">
      <p>
        Foreman: {userName(data, job.dispatch.foremanId)}
        <br />
        Crew: {job.dispatch.employeeIds.map((id) => userName(data, id)).join(', ')}
        <br />
        {job.outsourced ? (
          <>Subcontractor: {subcontractorOf(data, job)?.name}, with its own trucks and equipment</>
        ) : (
          <>
            Trucks: {job.dispatch.truckIds.length}, driven by{' '}
            {job.dispatch.driverIds.map((id) => userName(data, id)).join(', ')}
            <br />
            Equipment: {job.dispatch.equipmentIds.map((id) => data.equipment.find((e) => e.id === id)?.name).join(', ')}
          </>
        )}
      </p>
    </Panel>
  );
};

const BACK = { to: '/app/jobs', label: 'All jobs' };

const JobPage: React.FC = () => {
  const { jobId = '' } = useParams();
  const data = useData();
  const role = useHerOpsStore((state) => state.role);
  const me = useActorId();
  const simulateRequest = useHerOpsStore((state) => state.simulateRequest);
  const job = data.jobs.find((item) => item.id === jobId);

  if (!job) {
    return (
      <Page title="Job not found">
        <Panel>
          <p>
            {jobId === SCENARIO_JOB_ID
              ? 'The demonstration request has not arrived yet.'
              : 'No job has that reference.'}
          </p>
          {jobId === SCENARIO_JOB_ID && <IonButton onClick={simulateRequest}>Receive the request</IonButton>}
          <p>
            <Link to="/app/jobs">All jobs</Link>
          </p>
        </Panel>
      </Page>
    );
  }

  if (visibleJobs([job], me, role).length === 0 || !canSee(data, role, 'jobs')) {
    return (
      <Page title={job.number}>
        <Panel>
          <p>
            {role === 'employee'
              ? 'This job is not assigned to you.'
              : 'Accounting sees a job once its completion is approved.'}
          </p>
          <NeedsRole roles={['owner', 'foreman']} what="Seeing this job now" />
          <p>
            <Link to="/app/jobs">All jobs</Link>
          </p>
        </Panel>
      </Page>
    );
  }

  const index = stageIndex(job.stage);
  const seesPrices = role !== 'employee';
  const planner = role === 'owner' || role === 'foreman';
  const started = data.timeEntries.some((entry) => entry.jobId === job.id);
  const fixedPrice = templateOf(data, job).unit === 'tasks';

  return (
    <Page title={job.title} lede={`${job.number} · ${customerName(data, job)} · ${job.address}`} back={BACK}>
      <p>
        <StageBadge stage={job.stage} />{' '}
        {job.schedule && <span className="badge">Work date {day(job.schedule.date)}</span>}
      </p>
      <Progress stage={job.stage} />
      {job.returnNote && job.stage === 'analyzed' && (
        <div className="notice error">Returned for revision: {job.returnNote}</div>
      )}

      {role === 'owner' && job.stage === 'released' && <ValueSummary job={job} />}
      {/* Whoever cannot act on this step yet sees what was read first. */}
      {job.analysis && role === 'owner' && job.stage === 'analyzed' && <Reader job={job} />}
      {role !== 'employee' && <ProjectPanel job={job} />}
      <StagePanel job={job} />
      {job.analysis &&
        planner &&
        index <= stageIndex('estimated') &&
        !(role === 'owner' && job.stage === 'analyzed') && <Reader job={job} />}

      <div className="cols">
        {job.analysis ? <AnalysisPanel job={job} editable={planner && index <= stageIndex('scheduled')} /> : null}
        {seesPrices ? <EstimateView job={job} /> : null}
      </div>

      {planner && !fixedPrice && (job.stage === 'scheduled' || (job.stage === 'dispatched' && !started)) && (
        <SchedulePanel job={job} primary={false} />
      )}
      {planner && !fixedPrice && index >= stageIndex('estimated') && index <= stageIndex('scheduled') && (
        <InspectionPanel key={job.revision} job={job} primary={false} />
      )}

      <div className="cols">
        {seesPrices && job.estimate && (
          <Panel title="Approvals">
            <ApprovalStamps job={job} />
          </Panel>
        )}
        <AssignedResources job={job} />
        {planner && index >= stageIndex('completed') && (
          <Panel title="Field record">
            <TimeEntries job={job} />
            <EvidenceList job={job} />
          </Panel>
        )}
      </div>

      {role === 'owner' && job.stage !== 'released' && job.estimate && <ValueSummary job={job} />}
      {job.analysis && planner && index > stageIndex('estimated') && <Reader job={job} />}
      {!(job.analysis && planner) && <RequestEmail job={job} />}
      {role !== 'employee' && <Activity job={job} />}
    </Page>
  );
};

export default JobPage;
