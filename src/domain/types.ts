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
  | 'act.loads'
  | 'act.crewTime'
  | 'act.completionReview'
  | 'act.invoicePrepare'
  | 'act.invoiceRelease'
  | 'act.project';

export type Permissions = Record<Role, Capability[]>;

/** One business using the platform. Roles and what they may do are set per company. */
export interface Company {
  id: string;
  name: string;
  permissions: Permissions;
}

/** A step the crew must finish before work is handed over. Evidence steps need a photo attached. */
export interface ChecklistTemplateItem {
  id: string;
  label: string;
  required: boolean;
  kind: 'task' | 'evidence';
}

export interface ChecklistItem extends ChecklistTemplateItem {
  done: boolean;
  doneById?: string;
  doneAt?: string;
  evidenceId?: string;
}

/** The rules a kind of service follows. Services that need no custom price skip the approval chain. */
export interface WorkflowTemplate {
  id: string;
  name: string;
  /** Scope, financial and customer approvals must be recorded before scheduling. */
  approvalRequired: boolean;
  /** A utility locate must be confirmed before anyone is sent to dig. */
  locateRequired: boolean;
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
  analyzed: false;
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
}

export interface Service {
  id: string;
  companyId: string;
  name: string;
  templateId: string;
}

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

export interface Evidence {
  id: string;
  label: string;
  image: string;
  byId: string;
  at: string;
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
  actualLoads?: number;
  /** Loads hauled per work day. `actualLoads` is their sum. */
  loadLog?: Record<string, number>;
  /** Priced additions to the scope. */
  extras?: ScopeExtra[];
  locate?: { ticket: string; byId: string; at: string };
  /** The clarification a person approved. Sending is simulated. */
  reply?: { text: string; byId: string; at: string };
  submission?: { byId: string; at: string; note: string };
  /** `override` is the Owner's reason for accepting a record that falls short of the approved work. */
  completion?: Approval & { override?: string };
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
  | { type: 'addEvidence'; jobId: string; label: string; image: string }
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
  | { type: 'addDocument'; projectId: string; jobId?: string; name: string; kind: DocumentKind; source: string }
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
  | { type: 'recordLoads'; jobId: string; loads: number }
  | { type: 'addCrewTime'; jobId: string; userId: string; hours: number }
  | { type: 'submitWork'; jobId: string; note: string }
  | { type: 'approveCompletion'; jobId: string; comment: string; override?: string }
  | { type: 'recordCustomerDecision'; jobId: string; accepted: boolean; note: string }
  | { type: 'returnWork'; jobId: string; comment: string }
  | { type: 'prepareInvoice'; jobId: string }
  | { type: 'releaseInvoice'; invoiceId: string };

export type Result = { ok: true; data: AppData } | { ok: false; reason: string };
