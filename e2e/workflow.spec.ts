import type { Page } from '@playwright/test';

import { asRole, button, desktopOnly, expect, test, verifyAll } from './helpers';

const step = (page: Parameters<typeof button>[0], n: number) =>
  expect(page.getByTestId('guide')).toContainText(`step ${n} of 13`);

const ENTRIES = {
  'the homepage': async (page: Page) => {
    await page.goto('./');
    await button(page, /Launch Interactive Demo/)
      .first()
      .click();
  },
  'a direct app link': async (page: Page) => {
    await page.goto('./app/dashboard');
    await button(page, 'Start guided demo').click();
  },
};

for (const [entry, open] of Object.entries(ENTRIES))
  test(`runs the excavation job from ${entry} to a released invoice`, async ({ page }) => {
    desktopOnly(page);
    await open(page);
    await expect(page).toHaveURL(/\/app\/jobs\/job-2041$/);
    await expect(page.getByText('Simulated email')).toBeVisible();

    await button(page, 'Analyze request').click();
    await expect(page.getByTestId('analysis')).toContainText('advisory only');
    await step(page, 2);

    // Site inspection, including a rejected invalid measurement.
    await asRole(page, 'foreman');
    const inspection = page.getByTestId('inspection');
    await inspection.getByLabel('Site conditions (required)').fill('Firm clay, dry');
    await inspection.getByLabel('Length (ft)').fill('-5');
    await button(page, 'Save inspection and estimate').click();
    await expect(page.getByRole('alert')).toContainText('greater than zero');
    await inspection.getByLabel('Length (ft)').fill('120');
    await button(page, 'Add photo: Staked site before excavation').click();
    await button(page, 'Save inspection and estimate').click();
    await expect(page.getByTestId('estimate')).toContainText('800 yd³');
    await expect(page.getByTestId('estimate')).toContainText('84');
    // The Foreman sees the quantities but no prices.
    await expect(page.getByTestId('estimate-total')).toHaveCount(0);
    await expect(page.getByTestId('estimate')).not.toContainText('$');
    await asRole(page, 'estimator');
    const firstTotal = await page.getByTestId('estimate-total').innerText();

    // Nobody can get ahead of the Foreman's scope approval, then the Estimator, then the Owner.
    await expect(button(page, 'Approve scope')).toHaveCount(0);
    await asRole(page, 'owner');
    await expect(button(page, 'Approve price')).toHaveCount(0);
    await asRole(page, 'foreman');
    await button(page, 'Approve scope').click();
    await asRole(page, 'estimator');
    await button(page, 'Submit price').click();
    await asRole(page, 'owner');
    await button(page, 'Approve price').click();
    await step(page, 6);

    // A material change withdraws every approval and reprices the job.
    await asRole(page, 'foreman');
    await page.getByTestId('inspection').getByLabel('Length (ft)').fill('150');
    await button(page, 'Save inspection and estimate').click();
    await step(page, 3);
    await expect(page.getByTestId('approval')).toContainText('Not yet given');
    await asRole(page, 'estimator');
    await expect(page.getByTestId('estimate-total')).not.toHaveText(firstTotal);
    const total = await page.getByTestId('estimate-total').innerText();
    await asRole(page, 'foreman');
    await button(page, 'Approve scope').click();
    await asRole(page, 'estimator');
    await button(page, 'Submit price').click();
    await asRole(page, 'owner');
    await button(page, 'Approve price').click();

    // Nothing is scheduled until the customer accepts the price.
    await expect(page.getByTestId('acceptance')).toContainText('not scheduled until they do');
    await expect(page.getByTestId('guide')).toContainText('Record customer acceptance');
    await button(page, 'Record acceptance').click();

    // Weather changes the recommendation before a person confirms.
    const advice = page.getByTestId('recommendation');
    await expect(advice).toContainText('start Thu, Dec 17 with 6 trucks');
    await button(page, 'Simulate weather risk').click();
    await expect(advice).toContainText('start Fri, Dec 18');
    await expect(advice).toContainText('avoids about $5,700.00');
    await button(page, 'Confirm schedule').click();
    await step(page, 7);
    await button(page, 'Dispatch job').click();
    await expect(page.getByRole('alert')).toContainText('utility locate');
    await button(page, 'Confirm locate').click();
    await button(page, 'Dispatch job').click();
    await step(page, 8);

    // Field work.
    await asRole(page, 'employee');
    await expect(button(page, 'Clock in')).toBeDisabled();
    await button(page, 'Demo: go to work day').click();
    await button(page, 'Clock in').click();
    await expect(button(page, 'Clock in')).toHaveCount(0);
    await button(page, 'Demo: +4 hours').click();
    await button(page, 'Clock out').click();
    // Progress is calculated from the checklist, and a photo item needs a photo first.
    await expect(page.getByTestId('progress')).toHaveText('0%');
    await expect(button(page, 'Mark done: Finished grade photographed')).toBeDisabled();
    await button(page, 'Mark done: Work area marked out').click();
    await expect(page.getByTestId('progress')).toHaveText('25%');
    await button(page, 'Add photo').click();
    await button(page, 'Mark done: Finished grade photographed').click();
    await expect(page.getByTestId('progress')).toHaveText('50%');
    // Zero loads needs an explanation; a real count is accepted without any approval.
    await page.getByLabel('Loads completed').fill('0');
    await button(page, 'Submit work report').click();
    await expect(page.getByRole('alert')).toContainText('Explain why');
    await page.getByLabel('Loads completed').fill('18');
    await button(page, 'Submit work report').click();
    await expect(page.getByTestId('my-work')).toContainText('Waiting for the Foreman');
    // Moving on as the Foreman fills in the rest of the crew (guided demo only).
    // Reported work is not finished work: the job stays on site until the Foreman verifies it.
    await step(page, 9);

    await asRole(page, 'foreman');
    await verifyAll(page);
    await step(page, 10);
    await expect(page.getByTestId('reports')).toContainText('105 of 105');
    // Only management closes the job.
    await expect(page.getByTestId('close-job')).toContainText('Only management closes a job');
    // The crew never sees prices.
    await asRole(page, 'employee');
    await expect(page.getByTestId('office')).toBeVisible();
    await expect(page.getByText('$')).toHaveCount(0);

    await asRole(page, 'owner');
    await button(page, 'Close job').click();
    await step(page, 11);

    // Invoicing: Accounting prepares, only the Owner releases.
    await asRole(page, 'accounting');
    await button(page, 'Prepare invoice').click();
    await expect(page.getByTestId('invoice-total')).toHaveText(total);
    await expect(button(page, 'Authorize and release')).toBeDisabled();
    await asRole(page, 'owner');
    await button(page, 'Authorize and release').click();
    await step(page, 13);
    await expect(button(page, 'Authorize and release')).toHaveCount(0);
    await expect(page.getByTestId('invoice')).toContainText('cannot be released again');
    await expect(page.getByTestId('audit')).toContainText('nothing was sent');

    // Progress survives a refresh and a visit to the homepage.
    await page.reload();
    await step(page, 13);
    await expect(page.getByTestId('invoice-total')).toHaveText(total);
    await page.goto('./');
    await button(page, /Launch Interactive Demo/)
      .first()
      .click();
    await step(page, 13);
  });
