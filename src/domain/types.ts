export type Role = 'owner' | 'estimator' | 'foreman' | 'employee' | 'accounting';

export type ModuleKey =
  | 'dashboard'
  | 'inbox'
  | 'jobs'
  | 'estimates'
  | 'approvals'
  | 'schedule'
  | 'invoices'
  | 'workforce'
  | 'equipment'
  | 'suppliers'
  | 'financials'
  | 'opportunities'
  | 'subcontractors'
  | 'roadmap';

/** What a role may do. Every command needs one `act.*` capability; every module needs its `module.*` one. */
export type Capability =
  | `module.${ModuleKey}`
  /** May see prices, estimates, invoices and the amounts in the audit history. */
  | 'data.finance'
  | 'act.plan'
  | 'act.inspect'
  | 'act.evidence'
  | 'act.scopeApprove'
  | 'act.price'
  | 'act.financialApprove'
  | 'act.returnForRevision'
  | 'act.customerDecision'
  | 'act.schedule'
  | 'act.field'
  | 'act.assign'
  | 'act.closeJob'
  | 'act.issue'
  | 'act.crewTime'
  | 'act.completionReview'
  | 'act.invoicePrepare'
  | 'act.invoiceRelease'
  | 'act.project'
  | 'act.subcontract';

export type Permissions = Record<Role, Capability[]>;

/** One business using the platform. Roles and what they may do are set per company. */
export interface Company {
  id: string;
  name: string;
  permissions: Permissions;
}

export type WorkUnit = 'loads' | 'tasks';

/** A step the crew must finish before work is handed over. Evidence steps need a photo attached. */
export interface ChecklistTemplateItem {
  id: string;
  label: string;
  required: boolean;
  kind: 'task' | 'evidence' | 'inspection';
  /** For a photo item: the only photo category it accepts. */
  category?: EvidenceCategory;
}

export interface ChecklistItem extends ChecklistTemplateItem {
  done: boolean;
  doneById?: string;
  doneAt?: string;
  evidenceId?: string;
  /** Produced by the guided crew simulation, not entered by a person. */
  simulated?: boolean;
}

/** The rules a kind of service follows. Services that need no custom price skip the approval chain. */
export interface WorkflowTemplate {
  id: string;
  name: string;
  /** Scope, financial and customer approvals must be recorded before scheduling. */
  approvalRequired: boolean;
  /** A utility locate must be confirmed before anyone is sent to dig. */
  locateRequired: boolean;
  /** What one unit of work means. Loads are counted per person per day; tasks are checklist items. */
  unit: WorkUnit;
  /** Copied onto each job when it is dispatched. Progress is calculated from it. */
  checklist: ChecklistTemplateItem[];
}

/** A body of work for one customer. Each work package is a job under it. */
export interface Project {
  id: string;
  companyId: string;
  serviceId: string;
  name: string;
  status: 'planning' | 'active' | 'complete';
}

export type DocumentKind = 'plan' | 'bid' | 'specification' | 'permit' | 'photo' | 'other';

/** A record that a document exists. No file contents are kept, and nothing reads the document yet. */
export interface ProjectDocument {
  id: string;
  projectId: string;
  /** Set when the document belongs to one work package. */
  jobId?: string;
  name: string;
  kind: DocumentKind;
  source: string;
  addedById: string;
  addedAt: string;
  /** 'prepared' only for a shipped fictional sample; every other file stays unanalyzed. */
  analyzed: false | 'prepared';
  revision?: string;
  fileName?: string;
  /** The shipped sample this file matched, if any. */
  sampleId?: string;
}

/** One result of the prepared analysis. It cites documents and keeps every value; it never picks one. */
export interface AnalysisFinding {
  id: string;
  projectId: string;
  key: string;
  kind: 'conflict' | 'missing' | 'exclusion' | 'requirement' | 'invalid';
  severity: 'critical' | 'warning' | 'info';
  summary: string;
  sources: string[];
  values: { documentId: string; label: string; value: string }[];
  blockerId?: string;
  status: 'open' | 'resolved';
  resolution?: string;
  resolvedById?: string;
  resolvedAt?: string;
}

/** An operational prerequisite a work package needs before it can be scheduled. */
export interface Prerequisite {
  id: string;
  label: string;
  done: boolean;
  doneById?: string;
  doneAt?: string;
}

/** Something that must be settled before the affected work packages can be approved. */
export interface Blocker {
  id: string;
  projectId: string;
  workPackageIds: string[];
  severity: 'critical' | 'warning';
  status: 'open' | 'resolved';
  summary: string;
  raisedById: string;
  raisedAt: string;
  resolution?: string;
  resolvedById?: string;
  resolvedAt?: string;
  findingId?: string;
}

export interface Service {
  id: string;
  companyId: string;
  name: string;
  templateId: string;
  /** Configured price for a service sold at a fixed price. Sample figure, not decided with the customer. */
  priceCents?: number;
}

/** A neighborhood whose residents order services from a dedicated link. */
export interface Community {
  id: string;
  name: string;
  customerId: string;
  serviceIds: string[];
}

/** A resident household on a community roster. Registration verifies the resident against this record. */
export interface Household {
  id: string;
  communityId: string;
  name: string;
  address: string;
  /** First digits of the phone number on file. A placeholder verification method, not decided. */
  phonePrefix: string;
  registered: boolean;
  /** The request that used the complimentary first service. */
  complimentaryJobId?: string;
}

/** What a resident can do. These commands act for a household, not for a staff role. */
export type ResidentCommand =
  | { type: 'registerResident'; communityId: string; name: string; address: string; phone: string }
  | { type: 'requestService'; householdId: string; serviceId: string };

export type Stage =
  | 'received'
  | 'analyzed'
  | 'estimated'
  | 'pricing'
  | 'owner_review'
  | 'approved'
  | 'scheduled'
  | 'dispatched'
  | 'in_progress'
  | 'submitted'
  | 'completed'
  | 'invoiced'
  | 'released';

export type Difficulty = 'standard' | 'moderate' | 'steep';

export interface User {
  id: string;
  name: string;
  role: Role;
  title: string;
  available: boolean;
  /** Drives a dump truck. Drivers are dispatched with trucks, not as field crew. */
  driver?: boolean;
  /** Set for crew of a subcontractor company. They are never part of the internal crew. */
  subcontractorId?: string;
}

/** A fictional outside company that can take a work package. It has its own crew, trucks and equipment. */
export interface Subcontractor {
  id: string;
  name: string;
  trade: string;
  /** The people who report work for it. They sign in as field employees of this company. */
  crewIds: string[];
}

/** A simulated offer from a subcontractor for one work package. No real bidding integration exists. */
export interface SubBid {
  id: string;
  jobId: string;
  subcontractorId: string;
  priceCents: number;
  days: number;
  trucks: number;
  note: string;
  status: 'open' | 'selected' | 'declined';
  simulated: true;
  at: string;
}

export interface Customer {
  id: string;
  name: string;
  contact: string;
  email: string;
}

export interface Truck {
  id: string;
  name: string;
  capacityYd3: number;
}

export interface Equipment {
  id: string;
  name: string;
  type: string;
  hourlyRateCents: number;
  maintenance: { date: string; note: string }[];
}

export interface Supplier {
  id: string;
  name: string;
  category: string;
  leadDays: number;
}

export interface Material {
  id: string;
  supplierId: string;
  name: string;
  unit: string;
  priceCents: number;
}

export interface IncomingRequest {
  from: string;
  subject: string;
  body: string;
  receivedAt: string;
  lengthFt: number;
  widthFt: number;
  depthFt: number;
  requestedBy: string;
  instructions: string;
  missing: string[];
}

export interface Analysis {
  requirements: string[];
  scope: string[];
  known: string[];
  missing: string[];
  assumptions: string[];
  nextSteps: string[];
}

export type EvidenceCategory = 'Before' | 'Progress' | 'Finished' | 'Issue' | 'Other';

export interface Evidence {
  id: string;
  label: string;
  image: string;
  category?: EvidenceCategory;
  byId: string;
  at: string;
  simulated?: boolean;
}

export interface Inspection {
  lengthFt: number;
  widthFt: number;
  depthFt: number;
  difficulty: Difficulty;
  conditions: string;
  equipmentIds: string[];
  notes: string;
}

export interface EstimateLine {
  key: 'labor' | 'equipment' | 'haul' | 'materials' | 'mobilization' | 'extra' | 'contingency';
  label: string;
  detail: string;
  amountCents: number;
}

export interface Estimate {
  areaSqFt: number;
  bankYd3: number;
  looseYd3: number;
  loads: number;
  truckCapacityYd3: number;
  /** The rate sheet the price was calculated from. */
  pricingVersion: string;
  laborHours: number;
  equipmentHours: number;
  lines: EstimateLine[];
  totalCents: number;
}

export interface Approval {
  byId: string;
  at: string;
  revision: number;
  comment: string;
}

export interface Schedule {
  date: string;
  startTime: string;
  truckCount: number;
  weatherRisk: boolean;
}

export interface Dispatch {
  foremanId: string;
  employeeIds: string[];
  truckIds: string[];
  driverIds: string[];
  equipmentIds: string[];
  at: string;
}

export interface ScopeExtra {
  line: string;
  amountCents: number;
}

export interface Job {
  id: string;
  /** Set when this job is a work package of a project. */
  projectId?: string;
  number: string;
  title: string;
  companyId: string;
  serviceId: string;
  customerId: string;
  project: string;
  address: string;
  stage: Stage;
  request: IncomingRequest;
  analysis?: Analysis;
  scope: string[];
  inspection?: Inspection;
  estimate?: Estimate;
  revision: number;
  revisions: { revision: number; totalCents: number; at: string; byId: string; reason: string }[];
  /** The Foreman's approval of the work to be done. It carries no price. */
  scopeApproval?: Approval;
  /** The Estimator's confirmation that the price is complete. */
  pricingApproval?: Approval;
  /** Authorized approval of the price, by a role that holds the financial approval capability. */
  financialApproval?: Approval;
  returnNote?: string;
  schedule?: Schedule;
  dispatch?: Dispatch;
  /** Calculated progress comes from these items; nobody types a percentage. */
  checklist: ChecklistItem[];
  evidence: Evidence[];
  /** Priced additions to the scope. */
  extras?: ScopeExtra[];
  locate?: { ticket: string; byId: string; at: string };
  /** The clarification a person approved. Sending is simulated. */
  reply?: { text: string; byId: string; at: string };
  /** The resident household that ordered this service. */
  householdId?: string;
  /** Operational prerequisites before scheduling. */
  prerequisites?: Prerequisite[];
  /** When management closed the job (final closure). */
  closedAt?: string;
  /** Operational issues and incomplete work recorded by the crew, Foreman or management. */
  issues?: JobIssue[];
  /** Set when management gives the work to a subcontractor. Its crew then replaces the internal crew. */
  outsourced?: { subcontractorId: string; bidId: string; selectedById: string; selectedAt: string };
  /** The configured price of a fixed-price service. A complimentary service is charged nothing. */
  servicePrice?: { cents: number; complimentary: boolean };
  /** Final closure. `override` is the Owner's reason for closing with work outstanding; `variance` notes hours below the estimate. */
  completion?: Approval & { override?: string; variance?: string };
  /** The customer's acceptance of one estimate revision, recorded by the Owner (simulated). */
  acceptance?: Approval;
}

export interface TimeEntry {
  id: string;
  jobId: string;
  userId: string;
  clockIn: string;
  clockOut?: string;
  enteredById: string;
  simulated?: boolean;
}

export interface JobIssue {
  id: string;
  text: string;
  kind: 'issue' | 'incomplete';
  byId: string;
  at: string;
}

/** Who is responsible for how much work on one day. One per person, job and day. */
export interface Assignment {
  id: string;
  jobId: string;
  userId: string;
  date: string;
  unit: WorkUnit;
  /** Planned quantity for the day. Zero for task work. */
  targetQuantity: number;
  createdById: string;
  createdAt: string;
  /** A reassigned or removed assignment is kept for the record. Only active ones count. */
  status: 'active' | 'reassigned' | 'removed';
  replacedById?: string;
  /** The target before management adjusted it. */
  originalTarget?: number;
}

/** What one employee actually accomplished on their assignment. The Foreman verifies it. */
export interface WorkReport {
  id: string;
  assignmentId: string;
  jobId: string;
  userId: string;
  date: string;
  quantity: number;
  note: string;
  issue?: string;
  /** Hours the person recorded on this job that day. A variance is noted, never a rejection. */
  hours: number;
  /** No photo from this person on this day. Flagged for follow-up, never a block. */
  evidenceMissing: boolean;
  /** Required tasks the employee says are not done. */
  incompleteTasks?: string[];
  simulated?: boolean;
  status: 'submitted' | 'verified' | 'returned';
  submittedAt: string;
  verifiedById?: string;
  verifiedAt?: string;
  reviewNote?: string;
}

export interface Invoice {
  id: string;
  number: string;
  jobId: string;
  status: 'draft' | 'released';
  lines: { label: string; amountCents: number }[];
  totalCents: number;
  preparedById: string;
  preparedAt: string;
  releasedById?: string;
  releasedAt?: string;
}

export interface AuditEvent {
  id: string;
  at: string;
  userId: string;
  jobId?: string;
  summary: string;
  /** The summary states an amount, so only roles that may see money can read it. */
  restricted?: boolean;
}

export interface AppData {
  now: string;
  /** The company whose roles apply to screens that are not about one job. */
  activeCompanyId: string;
  companies: Company[];
  services: Service[];
  templates: WorkflowTemplate[];
  projects: Project[];
  documents: ProjectDocument[];
  blockers: Blocker[];
  assignments: Assignment[];
  workReports: WorkReport[];
  subcontractors: Subcontractor[];
  bids: SubBid[];
  communities: Community[];
  households: Household[];
  /** True while the guided demonstration is running. Automatic crew simulation is only allowed then. */
  guidedDemo: boolean;
  findings: AnalysisFinding[];
  seq: number;
  weatherRisk: boolean;
  users: User[];
  customers: Customer[];
  trucks: Truck[];
  equipment: Equipment[];
  suppliers: Supplier[];
  materials: Material[];
  jobs: Job[];
  timeEntries: TimeEntry[];
  invoices: Invoice[];
  audit: AuditEvent[];
}

export type Command =
  | { type: 'analyze'; jobId: string }
  | { type: 'updateScope'; jobId: string; scope: string[] }
  | { type: 'saveInspection'; jobId: string; inspection: Inspection }
  | { type: 'addEvidence'; jobId: string; label: string; image: string; category?: EvidenceCategory }
  | { type: 'approveScope'; jobId: string; comment: string }
  | { type: 'submitPricing'; jobId: string; comment: string }
  | { type: 'approveFinancial'; jobId: string; comment: string }
  | { type: 'returnForRevision'; jobId: string; comment: string }
  | { type: 'schedule'; jobId: string; date: string; startTime: string; truckCount: number }
  | { type: 'priceScopeLine'; jobId: string; line: string; amountCents: number }
  | { type: 'confirmLocate'; jobId: string; ticket: string }
  | { type: 'approveReply'; jobId: string; text: string }
  | {
      type: 'dispatch';
      jobId: string;
      foremanId: string;
      employeeIds: string[];
      truckIds: string[];
      driverIds: string[];
      equipmentIds: string[];
    }
  | { type: 'openRevision'; jobId: string; reason: string }
  | { type: 'clockIn'; jobId: string }
  | { type: 'clockOut'; jobId: string }
  | {
      type: 'raiseBlocker';
      projectId: string;
      workPackageIds: string[];
      severity: Blocker['severity'];
      summary: string;
    }
  | { type: 'resolveBlocker'; blockerId: string; resolution: string }
  | { type: 'completeChecklistItem'; jobId: string; itemId: string; evidenceId?: string }
  | { type: 'reopenChecklistItem'; jobId: string; itemId: string }
  | { type: 'addCrewTime'; jobId: string; userId: string; hours: number }
  | {
      type: 'submitWorkReport';
      jobId: string;
      date: string;
      quantity: number;
      note: string;
      issue?: string;
      incompleteTasks?: string[];
    }
  | { type: 'verifyWorkReport'; jobId: string; userId: string; date: string; comment: string }
  | { type: 'returnWorkReport'; jobId: string; userId: string; date: string; comment: string }
  | { type: 'assignFollowUp'; jobId: string; date: string; userIds: string[]; targetQuantity: number }
  | {
      type: 'addDocument';
      projectId: string;
      jobId?: string;
      name: string;
      kind: DocumentKind;
      source: string;
      fileName?: string;
      sampleId?: string;
    }
  | { type: 'runPreparedAnalysis'; projectId: string }
  | { type: 'resolveFinding'; findingId: string; resolution: string }
  | { type: 'completePrerequisite'; jobId: string; itemId: string }
  | { type: 'completeInspection'; jobId: string; itemId: string }
  | { type: 'adjustTargets'; jobId: string; date: string; targets: { userId: string; quantity: number }[] }
  | { type: 'recordIssue'; jobId: string; text: string; kind: 'issue' | 'incomplete' }
  | { type: 'reassignWork'; jobId: string; date: string; fromUserId: string; toUserId?: string }
  | { type: 'closeJob'; jobId: string; comment: string; justification?: string }
  | { type: 'recordCustomerDecision'; jobId: string; accepted: boolean; note: string }
  | { type: 'prepareInvoice'; jobId: string }
  | { type: 'requestBids'; jobId: string }
  | { type: 'selectBid'; jobId: string; bidId: string }
  | { type: 'releaseInvoice'; invoiceId: string };

export type Result = { ok: true; data: AppData } | { ok: false; reason: string };
