import type { ModuleKey } from '../../domain/permissions';

import { PhoneEquipment, PhoneFinancials, PhoneInvoices, PhoneSuppliers, PhoneWorkforce } from './resources';
import { PhoneApprovals, PhoneEstimates, PhoneInbox, PhoneJobs, PhoneSchedule } from './work';

/** Phone versions of the list screens. Opportunities and roadmap are short enough to share. */
export const PHONE_PAGES: Partial<Record<ModuleKey, React.FC>> = {
  inbox: PhoneInbox,
  jobs: PhoneJobs,
  estimates: PhoneEstimates,
  approvals: PhoneApprovals,
  schedule: PhoneSchedule,
  workforce: PhoneWorkforce,
  equipment: PhoneEquipment,
  suppliers: PhoneSuppliers,
  invoices: PhoneInvoices,
  financials: PhoneFinancials,
};
