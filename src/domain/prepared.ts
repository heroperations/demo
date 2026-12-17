import type { DocumentKind } from './types';

/**
 * The prepared analysis of the shipped fictional sample package (see scripts/make-samples.py).
 * It is not read from any file: it is written by hand to match the samples, and is always shown as simulated.
 * A document gets this analysis only when its fingerprint matches a shipped sample.
 */
export const PREPARED_LABEL = 'Prepared analysis. Simulated';

export interface SampleDocument {
  id: string;
  name: string;
  kind: DocumentKind;
  revision: string;
  file: string;
}

export const SAMPLE_DOCUMENTS: SampleDocument[] = [
  {
    id: 'email',
    name: 'Customer request email (printout)',
    kind: 'other',
    revision: 'received 7 Dec 2026',
    file: '01-customer-request-email.pdf',
  },
  {
    id: 'bid-sheet',
    name: 'Owner earthwork bid sheet',
    kind: 'bid',
    revision: 'rev 1',
    file: '02-owner-earthwork-bid-sheet.pdf',
  },
  { id: 'proposal-a', name: 'Bidder A proposal', kind: 'bid', revision: 'rev 1', file: '03-bidder-a-proposal.pdf' },
  { id: 'proposal-b', name: 'Bidder B proposal', kind: 'bid', revision: 'rev 1', file: '04-bidder-b-proposal.pdf' },
  {
    id: 'workbook',
    name: 'Bidder workbook (earthwork pricing)',
    kind: 'bid',
    revision: 'rev 2',
    file: '05-bidder-workbook.xlsx',
  },
  {
    id: 'scope',
    name: 'Scope of work and work order WO-4410',
    kind: 'specification',
    revision: 'draft 1',
    file: '06-scope-of-work-and-work-order.pdf',
  },
  {
    id: 'plan-1',
    name: 'Grading plan, sheet 1 (CV-2210-A)',
    kind: 'plan',
    revision: 'CV-2210-A, 14 Oct 2026, preliminary',
    file: '07-plan-sheet-1.pdf',
  },
  {
    id: 'plan-2',
    name: 'Grading detail, sheet 2 (CV-2204-B)',
    kind: 'plan',
    revision: 'CV-2204-B, 30 Sep 2026, preliminary',
    file: '08-plan-sheet-2.pdf',
  },
  {
    id: 'geotech',
    name: 'Geotechnical summary (SRT-5531)',
    kind: 'specification',
    revision: 'rev 1',
    file: '09-geotechnical-summary.pdf',
  },
];

export const sampleById = (id: string): SampleDocument | undefined => SAMPLE_DOCUMENTS.find((item) => item.id === id);

export type FindingKind = 'conflict' | 'missing' | 'exclusion' | 'requirement' | 'invalid';
export type FindingSeverity = 'critical' | 'warning' | 'info';

export interface FindingDefinition {
  key: string;
  kind: FindingKind;
  severity: FindingSeverity;
  summary: string;
  /** The finding appears once every one of these sample documents has been attached and analyzed. */
  requires: string[];
  /** Every value that differs, with its source. The system never picks one. */
  values?: { documentId: string; label: string; value: string }[];
  /** Work package numbers, 1 to 4, in the order the project lists them. */
  affects: number[];
}

export const FINDING_DEFINITIONS: FindingDefinition[] = [
  {
    key: 'excavation-quantity',
    kind: 'conflict',
    severity: 'critical',
    summary: 'Excavation quantity differs across three sources',
    requires: ['bid-sheet', 'workbook', 'plan-1'],
    values: [
      { documentId: 'bid-sheet', label: 'Owner bid sheet, item 4', value: '8,150 CY' },
      { documentId: 'workbook', label: 'Bidder workbook, row 4 (adds 15 percent)', value: '9,370 CY' },
      { documentId: 'plan-1', label: 'Plan sheet 1 quantity summary', value: 'about 12,640 CY' },
    ],
    affects: [2, 3],
  },
  {
    key: 'import-quantity',
    kind: 'conflict',
    severity: 'critical',
    summary: 'Import quantity differs, and is a base item in one source and an alternate in another',
    requires: ['bid-sheet', 'workbook', 'plan-1'],
    values: [
      { documentId: 'bid-sheet', label: 'Owner bid sheet, item 5 (base item)', value: '24,600 CY' },
      { documentId: 'workbook', label: 'Bidder workbook, alternate B-1', value: '31,200 CY' },
      { documentId: 'plan-1', label: 'Plan sheet 1 quantity summary (compacted)', value: 'about 35,900 CY' },
    ],
    affects: [3],
  },
  {
    key: 'plan-identifiers',
    kind: 'conflict',
    severity: 'critical',
    summary: 'Two different plan identifiers and dates appear in the plan set',
    requires: ['plan-1', 'plan-2'],
    values: [
      { documentId: 'plan-1', label: 'Sheet 1', value: 'CV-2210-A, 14 Oct 2026' },
      { documentId: 'plan-2', label: 'Sheet 2', value: 'CV-2204-B, 30 Sep 2026' },
    ],
    affects: [1, 2, 3, 4],
  },
  {
    key: 'workbook-reference',
    kind: 'invalid',
    severity: 'critical',
    summary: 'Workbook total includes a broken cell reference in the import line',
    requires: ['workbook'],
    values: [{ documentId: 'workbook', label: 'Row 5, bid price formula', value: 'refers to a deleted cell (#REF!)' }],
    affects: [3],
  },
  {
    key: 'workbook-blanks',
    kind: 'missing',
    severity: 'warning',
    summary: 'Workbook has blank unit prices on moisture conditioning and rough grading, and a test-pit price of zero',
    requires: ['workbook'],
    values: [{ documentId: 'workbook', label: 'Rows 6, 8 and 9', value: 'blank, blank and 0' }],
    affects: [4],
  },
  {
    key: 'moisture-depth',
    kind: 'conflict',
    severity: 'warning',
    summary: 'Moisture conditioning depth differs between the bid sheet and the geotechnical summary',
    requires: ['bid-sheet', 'geotech'],
    values: [
      { documentId: 'bid-sheet', label: 'Owner bid sheet, item 6 (all lots)', value: '9 ft' },
      { documentId: 'geotech', label: 'Geotechnical summary', value: 'Zone I 7 ft, Zone II 9 ft' },
    ],
    affects: [4],
  },
  {
    key: 'bidder-prices',
    kind: 'conflict',
    severity: 'warning',
    summary:
      'Bidder proposals use the same lines with different unit prices and exclusions, so totals are not comparable',
    requires: ['proposal-a', 'proposal-b'],
    values: [
      { documentId: 'proposal-a', label: 'Bidder A excavation / import', value: '$6.85 / $18.40 per CY' },
      { documentId: 'proposal-b', label: 'Bidder B excavation / import', value: '$7.60 / $16.90 per CY' },
    ],
    affects: [2, 3],
  },
  {
    key: 'preliminary-plans',
    kind: 'requirement',
    severity: 'warning',
    summary: 'The plans are preliminary and marked not for construction; tie any price to the plan identifier and date',
    requires: ['plan-1'],
    affects: [1, 2, 3, 4],
  },
  {
    key: 'soil-testing',
    kind: 'missing',
    severity: 'warning',
    summary: 'Soil suitability testing of the existing stockpiles has not been done',
    requires: ['geotech', 'scope'],
    values: [{ documentId: 'geotech', label: 'Geotechnical summary', value: 'testing not done' }],
    affects: [2, 3],
  },
  {
    key: 'zone-lines',
    kind: 'missing',
    severity: 'warning',
    summary: 'Zone I and Zone II lot lines are not drawn on the plans or the geotechnical figure',
    requires: ['plan-2', 'geotech'],
    affects: [4],
  },
  {
    key: 'walls-drainage',
    kind: 'missing',
    severity: 'warning',
    summary: 'No wall design or detail is included, and it is not stated who builds walls and drainage structures',
    requires: ['plan-2', 'bid-sheet'],
    affects: [4],
  },
  {
    key: 'exclusions',
    kind: 'exclusion',
    severity: 'info',
    summary:
      'Scope exclusions: street stabilization (paving contractor), materials testing (Owner), off-site borrow permits (not included)',
    requires: ['scope', 'bid-sheet'],
    affects: [1, 2, 3, 4],
  },
  {
    key: 'wp2-requirements',
    kind: 'requirement',
    severity: 'info',
    summary:
      'Work package 2: pad cut about 140 ft by 70 ft and 3 ft deep, haul all spoil off site, keep the road entrance open, locate required, Foreman final inspection before closure',
    requires: ['scope', 'email'],
    affects: [2],
  },
];
