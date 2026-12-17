import { describe, expect, it } from 'vitest';

import { SCENARIO_JOB_ID as ID } from '../data/requests';
import { buildStage, JUMP_TARGETS } from '../data/seed';

import { PRICING_VERSION, RATES } from './estimate';
import type { AppData } from './types';
import { viewFor } from './visibility';

describe('what each role may read', () => {
  const data = buildStage('released');

  it('gives roles with finance access the data unchanged', () => {
    for (const role of ['owner', 'estimator', 'accounting'] as const) expect(viewFor(data, role)).toBe(data);
  });

  it.each(['foreman', 'employee'] as const)('removes every price and invoice for the %s', (role) => {
    const view = viewFor(data, role);
    for (const job of view.jobs) {
      expect(job.estimate?.lines ?? []).toEqual([]);
      expect(job.estimate?.totalCents ?? 0).toBe(0);
      expect(job.revisions.every((revision) => revision.totalCents === 0)).toBe(true);
      expect((job.extras ?? []).every((extra) => extra.amountCents === 0)).toBe(true);
    }
    expect(view.invoices).toEqual([]);
    expect(view.audit.some((event) => event.restricted)).toBe(false);
    // Nothing that states an amount reaches them through the history either.
    expect(view.audit.every((event) => !/\$\d/.test(event.summary))).toBe(true);
  });

  it('keeps the work itself: quantities, hours, loads and the audit trail of non-financial events', () => {
    const view = viewFor(data, 'foreman');
    const job = view.jobs.find((item) => item.id === ID)!;
    const original = data.jobs.find((item) => item.id === ID)!;
    expect(job.estimate).toMatchObject({
      loads: original.estimate!.loads,
      laborHours: original.estimate!.laborHours,
      bankYd3: original.estimate!.bankYd3,
    });
    expect(job.scope).toEqual(original.scope);
    expect(view.audit.length).toBeGreaterThan(0);
    expect(view.audit.length).toBeLessThan(data.audit.length);
  });

  it('shows no dollar amount anywhere in the Foreman view at any stage', () => {
    for (const stage of JUMP_TARGETS) {
      const view = viewFor(buildStage(stage), 'foreman');
      const dollars = JSON.stringify({ jobs: view.jobs, invoices: view.invoices, audit: view.audit }).match(/\$\s?\d/g);
      expect(dollars, stage).toBeNull();
      for (const job of view.jobs) expect(job.estimate?.totalCents ?? 0, stage).toBe(0);
    }
  });

  it('marks the audit entries that state an amount', () => {
    const restricted = data.audit.filter((event) => event.restricted);
    expect(restricted.length).toBeGreaterThan(0);
    expect(restricted.every((event) => /\$\d/.test(event.summary))).toBe(true);
    expect(data.audit.filter((event) => !event.restricted).every((event) => !/\$\d/.test(event.summary))).toBe(true);
  });

  it('is a view only: the stored data keeps its prices', () => {
    viewFor(data, 'foreman');
    expect(data.jobs.find((job) => job.id === ID)!.estimate!.totalCents).toBeGreaterThan(0);
  });

  it('treats a company without the capability as restricted, whatever the role', () => {
    const company = data.companies[0];
    const locked: AppData = {
      ...data,
      companies: [
        {
          ...company,
          permissions: { ...company.permissions, owner: company.permissions.owner.filter((c) => c !== 'data.finance') },
        },
      ],
    };
    expect(viewFor(locked, 'owner').invoices).toEqual([]);
  });
});

describe('the demonstration rate sheet', () => {
  const estimate = buildStage('estimated').jobs.find((job) => job.id === ID)!.estimate!;

  it('prices contingency at 10% and has no margin line', () => {
    expect(RATES.contingency).toBe(0.1);
    expect(estimate.lines.map((line) => line.key)).not.toContain('margin' as never);
    const direct = estimate.lines
      .filter((line) => line.key !== 'contingency')
      .reduce((sum, l) => sum + l.amountCents, 0);
    const contingency = estimate.lines.find((line) => line.key === 'contingency')!;
    expect(contingency.amountCents).toBe(Math.round(direct * 0.1));
    expect(contingency.detail).toMatch(/demonstration assumption/);
    expect(estimate.totalCents).toBe(direct + contingency.amountCents);
  });

  it('records which rate sheet the price came from', () => {
    expect(estimate.pricingVersion).toBe(PRICING_VERSION);
  });
});
