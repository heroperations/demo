import { defaultPermissions } from '../domain/permissions';
import {
  CONSTRUCTION_TEMPLATE,
  HOA_LANDSCAPE_TEMPLATE,
  HOA_SNOW_TEMPLATE,
  HOA_YARD_TEMPLATE,
  STANDARD_SERVICE_TEMPLATE,
} from '../domain/services';
import type {
  Subcontractor,
  Community,
  Company,
  Customer,
  Equipment,
  Household,
  Material,
  Service,
  Supplier,
  Truck,
  User,
  WorkflowTemplate,
} from '../domain/types';

/** All people, companies, assets and prices below are fictional. */
export const COMPANY = 'Ridgecrest Grading & Sitework';
export const COMPANY_ID = 'co-ridgecrest';

export const COMPANIES: Company[] = [{ id: COMPANY_ID, name: COMPANY, permissions: defaultPermissions() }];

export const SERVICE_IDS = {
  excavation: 'svc-excavation',
  driveway: 'svc-driveway-clearing',
  snow: 'svc-snow-clearing',
  landscape: 'svc-landscaping',
  yard: 'svc-yard-maintenance',
} as const;

export const SERVICES: Service[] = [
  { id: SERVICE_IDS.excavation, companyId: COMPANY_ID, name: 'Excavation', templateId: CONSTRUCTION_TEMPLATE.id },
  {
    id: SERVICE_IDS.driveway,
    companyId: COMPANY_ID,
    name: 'Driveway clearing',
    templateId: STANDARD_SERVICE_TEMPLATE.id,
  },
];

SERVICES.push({
  id: SERVICE_IDS.snow,
  companyId: COMPANY_ID,
  name: 'Driveway clearing (snow)',
  templateId: HOA_SNOW_TEMPLATE.id,
  // A sample figure. The real price is not decided.
  priceCents: 6500,
});

// Invented sample prices for the demonstration. None is a decision.
SERVICES.push(
  {
    id: SERVICE_IDS.landscape,
    companyId: COMPANY_ID,
    name: 'Landscaping visit',
    templateId: HOA_LANDSCAPE_TEMPLATE.id,
    priceCents: 8500,
  },
  {
    id: SERVICE_IDS.yard,
    companyId: COMPANY_ID,
    name: 'Yard maintenance',
    templateId: HOA_YARD_TEMPLATE.id,
    priceCents: 5500,
  },
);

export const TEMPLATES: WorkflowTemplate[] = [
  CONSTRUCTION_TEMPLATE,
  STANDARD_SERVICE_TEMPLATE,
  HOA_SNOW_TEMPLATE,
  HOA_LANDSCAPE_TEMPLATE,
  HOA_YARD_TEMPLATE,
];

/** All names, streets and phone digits below are invented. */
export const COMMUNITY_ID = 'comm-brampton';

export const COMMUNITIES: Community[] = [
  {
    id: COMMUNITY_ID,
    name: 'Brampton Municipal HOA',
    customerId: 'brampton',
    serviceIds: [SERVICE_IDS.snow, SERVICE_IDS.landscape, SERVICE_IDS.yard],
  },
];

const household = (id: string, name: string, address: string, phonePrefix: string): Household => ({
  id,
  communityId: COMMUNITY_ID,
  name,
  address,
  phonePrefix,
  registered: false,
});

export const HOUSEHOLDS: Household[] = [
  household('hh-1', 'Alex Rivera', '12 Maple Court', '214'),
  household('hh-2', 'Jamie Cho', '14 Maple Court', '469'),
  household('hh-3', 'Taylor Brooks', '3 Birch Lane', '972'),
  household('hh-4', 'Morgan Patel', '7 Birch Lane', '214'),
  household('hh-5', 'Sam Duarte', '21 Cedar Way', '817'),
  household('hh-6', 'Riley Nguyen', '25 Cedar Way', '469'),
];

export const PERSONA = {
  owner: 'user-owner',
  estimator: 'user-estimator',
  foreman: 'user-foreman',
  employee: 'user-employee',
  accounting: 'user-accounting',
} as const;

const person = (id: string, name: string, role: User['role'], title: string, available = true): User => ({
  id,
  name,
  role,
  title,
  available,
});

const subPerson = (id: string, name: string, title: string, subcontractorId: string): User => ({
  ...person(id, name, 'employee', title),
  subcontractorId,
});

const SUB_CREW: User[] = [
  subPerson('sub-redline-1', 'Mateo Cruz', 'Crew lead, Redline Haul & Grade (subcontractor)', 'sub-redline'),
  subPerson('sub-redline-2', 'Isla Brandt', 'Operator, Redline Haul & Grade (subcontractor)', 'sub-redline'),
  subPerson('sub-cedar-1', 'Noor Haddad', 'Crew lead, Cedar Ridge Earthworks (subcontractor)', 'sub-cedar'),
  subPerson('sub-cedar-2', 'Pavel Sokol', 'Operator, Cedar Ridge Earthworks (subcontractor)', 'sub-cedar'),
];

/** Two invented outside companies. Not real businesses; their bids are simulated. */
export const SUBCONTRACTORS: Subcontractor[] = [
  {
    id: 'sub-redline',
    name: 'Redline Haul & Grade',
    trade: 'Hauling and grading',
    crewIds: ['sub-redline-1', 'sub-redline-2'],
  },
  {
    id: 'sub-cedar',
    name: 'Cedar Ridge Earthworks',
    trade: 'Excavation and spoil removal',
    crewIds: ['sub-cedar-1', 'sub-cedar-2'],
  },
];

export const USERS: User[] = [
  person(PERSONA.owner, 'Elena Vance', 'owner', 'Owner and operations manager'),
  person(PERSONA.estimator, 'Tessa Moreno', 'estimator', 'Estimator'),
  person(PERSONA.foreman, 'Carlos Vega', 'foreman', 'Lead foreman'),
  person(PERSONA.employee, 'Devon Brooks', 'employee', 'Equipment operator'),
  person(PERSONA.accounting, 'Priya Nair', 'accounting', 'Accounting and admin'),
  person('user-hale', 'Jordan Hale', 'employee', 'Operator'),
  person('user-reyes', 'Marisol Reyes', 'employee', 'Grade checker'),
  person('user-okafor', 'Sam Okafor', 'employee', 'Laborer'),
  person('user-tran', 'Linh Tran', 'employee', 'Laborer', false),
  // Crew of two fictional subcontractor companies. They report as field employees of their own company.
  ...SUB_CREW,
  // One driver per dump truck, in truck order.
  ...['Ana Ruiz', 'Ben Carter', 'Chidi Eze', 'Dee Walsh', 'Eli Novak', 'Fran Ito', 'Gus Ortega', 'Hana Lee'].map(
    (name, index) => ({ ...person(`driver-${index + 1}`, name, 'employee', 'Truck driver'), driver: true }),
  ),
];

const customer = (id: string, name: string, contact: string): Customer => ({
  id,
  name,
  contact,
  email: `${contact.split(' ')[0].toLowerCase()}@${id}.example`,
});

export const CUSTOMERS: Customer[] = [
  customer('northfield', 'Northfield Development Group', 'Avery Quinn'),
  customer('holloway', 'Holloway Logistics Group', 'Dana Holloway'),
  customer('brampton', 'Brampton Municipal HOA', 'Riley Chen'),
  customer('sunbelt', 'Sunbelt Builders', 'Morgan Ortiz'),
  customer('mapleridge', 'Maple Ridge Properties', 'Casey Lund'),
  customer('harborview', 'Harborview Custom Homes', 'Jamie Park'),
  customer('alderbend', 'Alder Bend Land Partners, Ltd.', 'Morgan Ellis'),
];

export const TRUCKS: Truck[] = Array.from({ length: 8 }, (_, index) => ({
  id: `truck-${index + 1}`,
  name: `Dump truck #${index + 1}`,
  capacityYd3: 12,
}));

const machine = (id: string, name: string, type: string, rate: number, date: string, note: string): Equipment => ({
  id,
  name,
  type,
  hourlyRateCents: rate,
  maintenance: [{ date, note }],
});

export const EQUIPMENT: Equipment[] = [
  machine('exc-320', 'CAT 320 excavator', 'Excavator', 16500, '2026-11-23', '500-hour service and track tension'),
  machine('exc-e35', 'Bobcat E35 mini excavator', 'Excavator', 9500, '2026-12-02', 'Replaced hydraulic hose'),
  machine('skid-259', 'CAT 259D skid steer', 'Skid steer', 11500, '2026-12-09', 'Filters and fluids'),
  machine('dozer-d5', 'CAT D5 dozer', 'Dozer', 17500, '2026-10-29', 'Blade edge replaced'),
  machine('roller-cs', 'CS44 compactor', 'Compactor', 8500, '2026-09-17', 'Annual inspection'),
];

export const SUPPLIERS: Supplier[] = [
  { id: 'sup-stone', name: 'Blackland Aggregates', category: 'Aggregate and fill', leadDays: 1 },
  { id: 'sup-erosion', name: 'Prairie Erosion Supply', category: 'Erosion control', leadDays: 2 },
  { id: 'sup-dump', name: 'North County Disposal', category: 'Spoil disposal', leadDays: 0 },
];

export const MATERIALS: Material[] = [
  { id: 'mat-57', supplierId: 'sup-stone', name: '#57 limestone', unit: 'ton', priceCents: 4800 },
  { id: 'mat-fill', supplierId: 'sup-stone', name: 'Select fill', unit: 'yd³', priceCents: 3200 },
  { id: 'mat-fence', supplierId: 'sup-erosion', name: 'Silt fence', unit: 'ft', priceCents: 210 },
  { id: 'mat-fabric', supplierId: 'sup-erosion', name: 'Geotextile fabric', unit: 'yd²', priceCents: 185 },
  { id: 'mat-dump', supplierId: 'sup-dump', name: 'Clean spoil disposal', unit: 'load', priceCents: 4500 },
];
