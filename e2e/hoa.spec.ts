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

const SNOW = 'Driveway clearing (snow)';
const LANDSCAPE = 'Landscaping visit';
const YARD = 'Yard maintenance';

/** The photo items and required tasks of each service, as the crew sees them. */
const CHECKS: Record<string, { before: string; tasks: string[]; after: string }> = {
  [SNOW]: {
    before: 'Before photo of the driveway',
    tasks: ['Driveway cleared', 'Walkway and access areas cleared', 'Inspected for missed spots'],
    after: 'After photo of the driveway',
  },
  [LANDSCAPE]: {
    before: 'Before photo of the yard',
    tasks: ['Beds weeded and edged', 'Shrubs and hedges trimmed', 'Clippings removed from the property'],
    after: 'After photo of the yard',
  },
  [YARD]: {
    before: 'Before photo of the lawn',
    tasks: ['Lawn mowed and trimmed', 'Paths and driveway edges blown clean'],
    after: 'After photo of the lawn',
  },
};

const offer = (page: Page, service: string) => page.getByTestId('offer').filter({ hasText: service });

async function signIn(page: Page, who = { name: 'Alex Rivera', address: '12 Maple Court', phone: '(214) 555-0101' }) {
  await page.goto(PORTAL);
  await page.getByLabel('Full name').fill(who.name);
  await page.getByLabel('Street address').fill(who.address);
  await page.getByLabel(/^Phone number/).fill(who.phone);
  await button(page, 'Verify and continue').click();
  await expect(page.getByTestId('offer').first()).toBeVisible();
}

/** The crew photographs and ticks the service's items. Each photo item accepts only its own photo type. */
async function crewWork(page: Page, service: string): Promise<void> {
  const check = CHECKS[service];
  await page.getByLabel('Photo type').selectOption('Progress');
  await button(page, 'Add photo').click();
  await button(page, `Mark done: ${check.before}`).click();
  await expect(page.getByRole('alert')).toContainText('Before');
  await page.getByLabel('Photo type').selectOption('Before');
  await button(page, 'Add photo').click();
  await button(page, `Mark done: ${check.before}`).click();
  for (const label of check.tasks) await button(page, `Mark done: ${label}`).click();
  await page.getByLabel('Photo type').selectOption('Finished');
  await button(page, 'Add photo').click();
  await button(page, `Mark done: ${check.after}`).click();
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
  // Three residential services, and the first one is complimentary whichever is chosen.
  await expect(page.getByTestId('offer')).toHaveCount(3);
  for (const service of [SNOW, LANDSCAPE, YARD]) {
    await expect(offer(page, service)).toContainText('Your first service is complimentary');
  }
  await button(page, 'Request this service').first().click();
  await expect(page.getByTestId('request')).toContainText('Complimentary');
  await expect(page.getByTestId('request')).toContainText('Waiting to be scheduled');
  // The complimentary service is used up for every service. A repeat of the same service is refused while open.
  await expect(offer(page, LANDSCAPE)).toContainText('Standard price: $85.00');
  await expect(offer(page, YARD)).toContainText('Standard price: $55.00');
  await offer(page, SNOW).getByRole('button').click();
  await expect(offer(page, SNOW).getByRole('alert')).toContainText('already have an open request');
  // No staff screens, controls or other households.
  await expect(page.getByRole('button', { name: 'Demo controls' })).toHaveCount(0);
  await expect(page.getByText('Jamie Cho')).toHaveCount(0);
});

test('homeowner to invoice: complimentary landscaping, then paid yard maintenance', async ({ page }) => {
  desktopOnly(page);
  test.setTimeout(150_000);

  await signIn(page);
  await offer(page, LANDSCAPE).getByRole('button').click();
  await expect(page.getByTestId('request').first()).toContainText('Complimentary');

  // The request reaches the Owner's dashboard queue, then is scheduled and dispatched.
  const serve = async (service: string): Promise<void> => {
    await page.goto(PORTAL);
    const number = (await page.getByTestId('request').first().innerText()).match(/REQ-\d+/)![0];
    await page.goto('./app/dashboard');
    await asRole(page, 'owner');
    await expect(page.getByTestId('resident-requests')).toContainText(number);
    await page.goto('./app/jobs');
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
    await crewWork(page, service);
    await button(page, 'Submit work report').click();
    await asRole(page, 'foreman');
    await verifyAll(page);
    await asRole(page, 'owner');
    await button(page, 'Close job').click();
  };
  await serve(LANDSCAPE);
  // A complimentary service closes at no charge and records what it cost. There is no invoice step.
  await expect(page.getByTestId('audit')).toContainText('complimentary service, no invoice');
  await expect(page.getByTestId('absorbed')).toContainText('Charged to the homeowner: $0.00');
  await expect(page.getByTestId('absorbed')).toContainText(/Campaign cost absorbed: \$3\d\d\.\d\d/);
  await expect(page.getByTestId('before-after')).toContainText('Before');
  await expect(page.getByTestId('before-after')).toContainText('After');
  await page.goto(PORTAL);
  await expect(page.getByTestId('request').first()).toContainText('Done.');
  await expect(page.getByTestId('request').first()).toContainText('completed');
  await expect(page.getByTestId('request').first().getByTestId('before-after')).toBeVisible();
  await expect(offer(page, YARD)).toContainText('Standard price');

  await offer(page, YARD).getByRole('button').click();
  await expect(page.getByTestId('request').first()).toContainText('$55.00');
  await serve(YARD);
  await asRole(page, 'accounting');
  await button(page, 'Prepare invoice').click();
  await expect(page.getByTestId('invoice-total')).toHaveText('$55.00');
  await asRole(page, 'owner');
  await button(page, 'Authorize and release').click();
  await page.goto(PORTAL);
  await expect(page.getByTestId('request').first()).toContainText('invoice sent');

  // Campaign results come from the records. The illustration is labelled and shown only with money access.
  await page.goto('./app/dashboard');
  const campaign = page.getByTestId('campaign');
  await expect(campaign).toContainText('Registered households1 of 6');
  await expect(campaign).toContainText('Complimentary services1');
  await expect(campaign).toContainText('Paid repeat services1');
  await expect(campaign).toContainText('Invoiced$55.00');
  await expect(campaign).toContainText(/Campaign cost absorbed\$3\d\d\.\d\d/);
  await expect(campaign).toContainText('Revenue potential (illustration)');
  await expect(campaign).toContainText('not a forecast');
  await expect(page.getByTestId('households')).toContainText('Alex Rivera');
  await asRole(page, 'foreman');
  await page.goto('./app/jobs');
  await expect(page.getByText('$')).toHaveCount(0);
});

test('a paid yard service runs from the portal to a released invoice on a phone', async ({ page }) => {
  test.skip(page.viewportSize()!.width >= 992, 'phone layout');
  test.setTimeout(150_000);
  const who = { name: 'Jamie Cho', address: '14 Maple Court', phone: '(469) 555-0102' };
  await signIn(page, who);
  // The household's complimentary service is used on a request that stays open; the next one is paid.
  await offer(page, SNOW).getByRole('button').click();
  await offer(page, YARD).getByRole('button').click();
  await expect(page.getByTestId('request').first()).toContainText('$55.00');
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
  await crewWork(page, YARD);
  await button(page, 'Submit work report').click();
  await button(page, 'Done').click();

  await asRole(page, 'foreman');
  await verifyAll(page);
  await asRole(page, 'owner');
  await button(page, 'Close job').click();
  await asRole(page, 'accounting');
  await button(page, 'Prepare invoice').click();
  await expect(page.getByTestId('invoice-total')).toHaveText('$55.00');
  await asRole(page, 'owner');
  await button(page, 'Authorize and release').click();
  await page.goto(PORTAL);
  await expect(page.getByTestId('request').first()).toContainText('invoice sent');
});
