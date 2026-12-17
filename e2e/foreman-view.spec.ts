import { asRole, expect, jumpTo, test } from './helpers';

/** The Foreman approves scope and field work and never sees prices, on any screen or at any stage. */
const STAGES = [
  'estimated',
  'pricing',
  'owner_review',
  'approved',
  'scheduled',
  'in_progress',
  'submitted',
  'completed',
  'released',
];
const PAGES = [
  'dashboard',
  'inbox',
  'jobs',
  'jobs/job-2041',
  'jobs/job-2040',
  'jobs/job-2042',
  'approvals',
  'schedule',
  'workforce',
  'equipment',
  'suppliers',
  'estimates',
  'invoices',
  'financials',
  'roadmap',
];
const AMOUNT = /\$\s?\d/;

const CASES: [role: 'foreman' | 'employee', stages: string[]][] = [
  ['foreman', STAGES],
  ['employee', ['in_progress', 'completed', 'released']],
];

for (const [role, stages] of CASES)
  for (const stage of stages)
    test(`the ${role} sees no price at ${stage}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.goto('./app/dashboard');
      await jumpTo(page, stage);
      await asRole(page, role);
      for (const path of PAGES) {
        await page.goto(`./app/${path}`);
        await expect(page.locator('h1, [data-testid="app-title"]').first()).toBeVisible();
        const text = await page.locator('body').innerText();
        expect(text, `${role} at ${stage} on /${path}`).not.toMatch(AMOUNT);
      }
    });
