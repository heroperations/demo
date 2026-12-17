import type { Capability, Job } from '../../domain/types';

export interface ApprovalStepInfo {
  title: string;
  action: string;
  done: string;
  command: 'approveScope' | 'submitPricing' | 'approveFinancial';
  /** Whoever holds this capability may take the step. */
  capability: Capability;
  /** Shown to everyone else. */
  waitingFor: string;
}

/** The three office steps between a measured job and a priced, approved one. */
export const APPROVAL_STEPS: Partial<Record<Job['stage'], ApprovalStepInfo>> = {
  estimated: {
    title: 'Scope review',
    action: 'Approve scope',
    done: 'Scope approved.',
    command: 'approveScope',
    capability: 'act.scopeApprove',
    waitingFor: 'The Foreman reviews the scope first. They see no prices.',
  },
  pricing: {
    title: 'Pricing',
    action: 'Submit price',
    done: 'Price submitted for financial approval.',
    command: 'submitPricing',
    capability: 'act.price',
    waitingFor: 'The Estimator checks the price before it goes for financial approval.',
  },
  owner_review: {
    title: 'Financial approval',
    action: 'Approve price',
    done: 'Price approved.',
    command: 'approveFinancial',
    capability: 'act.financialApprove',
    waitingFor: 'Financial approval comes after the scope is approved and the price is submitted.',
  },
};
