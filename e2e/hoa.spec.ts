import type { Page } from '@playwright/test';

import {
  asRole,
  button,
  closeDemoControls,
  desktopOnly,
  expect,
  openDemoControls,
  settled,
  test,
  verifyAll,
} from './helpers';

const PORTAL = './hoa/comm-brampton';

async function signIn(page: Page): Promise<void> {
  await page.goto(PORTAL);
  await page.getByLabel('Full name').fill('Alex Rivera');
  await page.getByLabel('Street address').fill('12 Maple Court');
  await page.getByLabel(/^Phone number/).fill('(214) 555-0101');
  await button(page, 'Verify and continue').click();
  await expect(page.getByTestId('offer')).toBeVisible();
}

test('a resident is verified against the roster and sees only their own page', async ({ page }) => {
  await page.goto(PORTAL);
  await page.getByLabel('Full name').fill('Alex Rivera');
  await page.getByLabel('Street address').fill('12 Maple Court');
  await page.getByLabel(/^Phone number/).fill('999');
  await button(page, 'Verify and continue').click();
  await expect(page.getByRole('alert')).toContainText('Verification required');
  await page.getByLabel(/^Phone number/).fill('2145550101');
  await button(page, 'Verify and continue').click();
  await expect(page.getByTestId('offer')).toContainText('Your first service is complimentary');
  await button(page, 'Request this service').click();
  await expect(page.getByTestId('request')).toContainText('Complimentary');
  await expect(page.getByTestId('request')).toContainText('Waiting to be scheduled');
  // One open request per service.
  await button(page, 'Request again').click();
  await expect(page.getByRole('alert')).toContainText('already have an open request');
  // No staff screens, controls or other households.
  await expect(page.getByRole('button', { name: 'Demo controls' })).toHaveCount(0);
  await expect(page.getByText('Jamie Cho')).toHaveCount(0);
});

test('homeowner to invoice: complimentary first service, then a paid repeat', async ({ page }) => {
  desktopOnly(page);
  test.setTimeout(120_000);

  await signIn(page);
  await button(page, 'Request this service').click();
  await expect(page.getByTestId('request')).toContainText('Complimentary');

  // The Owner schedules and dispatches, the crew works, the Foreman verifies, the Owner closes at no charge.
  const serve = async (): Promise<void> => {
    // The newest request is the one listed first on the resident page.
    await page.goto(PORTAL);
    const number = (await page.getByTestId('request').first().innerText()).match(/REQ-\d+/)![0];
    await page.goto('./app/jobs');
    await asRole(page, 'owner');
    await page.getByRole('link', { name: new RegExp(number) }).click();
    await button(page, 'Confirm schedule').click();
    await page.getByLabel('Devon Brooks').check();
    await button(page, 'Dispatch job').click();
    await asRole(page, 'employee');
    await button(page, 'Clock in').click();
    const demo = await openDemoControls(page);
    await demo.getByRole('button', { name: 'Advance 4 hours' }).click();
    await closeDemoControls(page);
    await button(page, 'Clock out').click();
    await button(page, 'Add photo').click();
    await button(page, 'Mark done: Before photo of the driveway').click();
    for (const label of ['Driveway cleared', 'Walkway and access areas cleared', 'Inspected for missed spots']) {
      await button(page, `Mark done: ${label}`).click();
    }
    await button(page, 'Add photo').click();
    await button(page, 'Mark done: After photo of the driveway').click();
    await button(page, 'Submit work report').click();
    await asRole(page, 'foreman');
    await verifyAll(page);
    await asRole(page, 'owner');
    await button(page, 'Close job').click();
  };
  await serve();
  // A complimentary service closes at no charge, so there is no invoice step.
  await expect(page.getByTestId('audit')).toContainText('complimentary service, no invoice');
  await page.goto(PORTAL);
  await expect(page.getByTestId('request')).toContainText('Done.');
  await expect(page.getByTestId('offer')).toContainText('Standard price');

  await button(page, 'Request again').click();
  await expect(page.getByTestId('request').first()).toContainText('$65.00');
  await serve();
  await asRole(page, 'accounting');
  await button(page, 'Prepare invoice').click();
  await expect(page.getByTestId('invoice-total')).toHaveText('$65.00');
  await asRole(page, 'owner');
  await button(page, 'Authorize and release').click();

  // Campaign performance counts the records, with no projection.
  await page.goto('./app/dashboard');
  const campaign = page.getByTestId('campaign');
  await expect(campaign).toContainText('Registered households1 of 6');
  await expect(campaign).toContainText('Complimentary services1');
  await expect(campaign).toContainText('Paid repeat services1');
  await expect(campaign).toContainText('$65.00');
  await asRole(page, 'foreman');
  await page.goto('./app/jobs');
  await expect(page.getByText('$')).toHaveCount(0);
});

test('a complimentary service runs end to end on a phone', async ({ page }) => {
  test.skip(page.viewportSize()!.width >= 992, 'phone layout');
  test.setTimeout(120_000);
  await signIn(page);
  await button(page, 'Request this service').click();
  const number = (await page.getByTestId('request').first().innerText()).match(/REQ-\d+/)![0];

  await page.goto('./app/jobs');
  await asRole(page, 'owner');
  await (await settled(page)).getByText(number).first().click();
  await button(page, 'Confirm schedule').click();
  await page.getByLabel('Devon Brooks').check();
  await button(page, 'Dispatch job').click();

  await asRole(page, 'employee');
  await button(page, 'Clock in').click();
  const demo = await openDemoControls(page);
  await demo.getByRole('button', { name: 'Advance 4 hours' }).click();
  await closeDemoControls(page);
  await button(page, 'Clock out').click();
  await button(page, 'Report work').click();
  await button(page, 'Add photo').click();
  await button(page, 'Mark done: Before photo of the driveway').click();
  for (const label of ['Driveway cleared', 'Walkway and access areas cleared', 'Inspected for missed spots']) {
    await button(page, `Mark done: ${label}`).click();
  }
  await button(page, 'Add photo').click();
  await button(page, 'Mark done: After photo of the driveway').click();
  await button(page, 'Submit work report').click();
  await button(page, 'Done').click();

  await asRole(page, 'foreman');
  await verifyAll(page);
  await asRole(page, 'owner');
  await button(page, 'Close job').click();
  await page.goto(PORTAL);
  await expect(page.getByTestId('request')).toContainText('Done.');
});
