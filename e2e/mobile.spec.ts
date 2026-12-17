import type { Page } from '@playwright/test';

import {
  asRole,
  button,
  closeDemoControls,
  expect,
  expectNoSidewaysScroll,
  isPhone,
  jumpTo,
  openDemoControls,
  settled,
  test,
  partialDay,
  verifyAll,
} from './helpers';

test.beforeEach(({ page }) => {
  test.skip(!isPhone(page), 'phone screens');
});

/** The screen on top of the navigation stack. */
const screen = (page: Page) => page.locator('ion-router-outlet > .ion-page:not(.ion-page-hidden)').last();
const action = (page: Page, name: string) => screen(page).getByRole('button', { name, exact: true });
const title = (page: Page) => screen(page).getByTestId('app-title');
/** Taps a row and waits for the screen it names. */
async function open(page: Page, row: string): Promise<void> {
  await screen(page).locator('ion-item').filter({ hasText: row }).click();
  await settled(page, row);
}
async function back(page: Page, to: string): Promise<void> {
  await screen(page).locator('ion-back-button').click();
  await settled(page, to);
}

/** The action is on screen without scrolling, the page starts at the top and nothing scrolls sideways. */
async function ready(page: Page, name: string | null): Promise<void> {
  await expect(screen(page)).toBeVisible();
  // A page the outlet does not know about is transparent, which "visible" alone does not catch.
  await expect(screen(page)).not.toHaveClass(/ion-page-invisible/);
  if (name) await expect(action(page, name)).toBeInViewport({ ratio: 0.99 });
  await expect
    .poll(() =>
      screen(page)
        .locator('ion-content')
        .evaluate((el) => Math.round(el.shadowRoot!.querySelector('.inner-scroll')!.scrollTop)),
    )
    .toBe(0);
  await expectNoSidewaysScroll(page);
}

/** How many screens of scrolling the current page holds. */
const screens = (page: Page) =>
  screen(page)
    .locator('ion-content')
    .evaluate((el) => {
      const scroller = el.shadowRoot!.querySelector('.inner-scroll')!;
      return scroller.scrollHeight / el.getBoundingClientRect().height;
    });

async function short(page: Page): Promise<void> {
  const limit = page.viewportSize()!.width < 360 ? 2 : 1.5;
  expect(await screens(page)).toBeLessThanOrEqual(limit);
  await expect(screen(page).locator('.email')).toHaveCount(0);
  await expect(screen(page).getByTestId('audit')).toHaveCount(0);
}

test('the excavation job runs from request to released invoice on phone screens', async ({ page }) => {
  await page.goto('./app/dashboard');
  await button(page, 'Start guided demo').click();
  await expect(title(page)).toHaveText('REQ-2041');
  await ready(page, 'Analyze request');
  await short(page);

  await action(page, 'Analyze request').click();
  await ready(page, 'Continue as Foreman');
  await action(page, 'Continue as Foreman').click();
  await ready(page, 'Record inspection');
  await short(page);
  await action(page, 'Record inspection').click();
  await ready(page, 'Save inspection and estimate');
  await screen(page).getByLabel('Site conditions (required)').fill('Firm clay, dry');
  await screen(page).getByLabel('Length (ft)').fill('-5');
  await action(page, 'Save inspection and estimate').click();
  await expect(screen(page).getByRole('alert')).toContainText('greater than zero');
  await screen(page).getByLabel('Length (ft)').fill('120');
  await action(page, 'Save inspection and estimate').click();

  // The Foreman approves the scope and sees no price.
  await ready(page, 'Approve scope');
  await short(page);
  await expect(screen(page).getByTestId('estimate-total')).toHaveCount(0);
  await action(page, 'Approve scope').click();
  await ready(page, 'Continue as Estimator');
  await action(page, 'Continue as Estimator').click();
  await ready(page, 'Submit price');
  const total = await screen(page).getByTestId('estimate-total').innerText();
  await action(page, 'Submit price').click();
  await ready(page, 'Continue as Owner / Manager');
  await action(page, 'Continue as Owner / Manager').click();
  await ready(page, 'Approve price');
  await action(page, 'Approve price').click();

  await ready(page, 'Record acceptance');
  await short(page);
  await action(page, 'Record acceptance').click();

  await ready(page, 'Confirm schedule');
  await short(page);
  await action(page, 'Change').click();
  await button(page, 'Simulate weather risk').click();
  await button(page, 'Done').click();
  await expect(screen(page).getByTestId('recommendation')).toContainText('start Fri, Dec 18');
  await action(page, 'Confirm schedule').click();

  await ready(page, 'Dispatch job');
  await short(page);
  await action(page, 'Dispatch job').click();
  await expect(screen(page).getByRole('alert')).toContainText('utility locate');
  await action(page, 'Confirm locate').click();
  await action(page, 'Dispatch job').click();

  await ready(page, 'Continue as Field Employee');
  await action(page, 'Continue as Field Employee').click();
  await ready(page, 'Clock in');
  await expect(action(page, 'Clock in')).toBeDisabled();
  await button(page, 'Demo shortcuts').click();
  await button(page, 'Demo: go to work day').click();
  await closeDemoControls(page);
  await action(page, 'Clock in').click();
  await expect(action(page, 'Clock out')).toBeVisible();
  await action(page, 'Report work').click();
  await page.getByLabel('Loads completed').fill('18');
  await button(page, 'Add photo').click();
  await button(page, 'Mark done: Finished grade photographed').click();
  await expect(page.getByTestId('progress')).toHaveText('25%');
  await button(page, 'Submit work report').click();
  await expect(page.getByRole('alert')).toContainText(/clock out/i);
  await button(page, 'Done').click();
  // The one hand-operated employee finishes their own day; the rest of the crew is simulated for the Foreman.
  const demo = await openDemoControls(page);
  await demo.getByRole('button', { name: 'Demo: +4 hours' }).click();
  await closeDemoControls(page);
  await action(page, 'Clock out').click();
  await action(page, 'Report work').click();
  await page.getByLabel('Loads completed').fill('18');
  await button(page, 'Submit work report').click();
  await button(page, 'Done').click();

  // Reported work is not finished work: the Foreman verifies each report first.
  await asRole(page, 'foreman');
  await verifyAll(page);
  await ready(page, 'Continue as Owner / Manager');
  await expect(screen(page).getByTestId('reports')).toContainText('84 of 84');
  await asRole(page, 'employee');
  await expect(screen(page).getByTestId('office')).toBeVisible();
  await expect(screen(page).getByText('$')).toHaveCount(0);

  await asRole(page, 'owner');
  await ready(page, 'Close job');
  await short(page);
  await action(page, 'Close job').click();
  await ready(page, 'Continue as Accounting');
  await action(page, 'Continue as Accounting').click();
  await ready(page, 'Prepare invoice');
  await action(page, 'Prepare invoice').click();
  await expect(screen(page).getByTestId('invoice-total')).toHaveText(total);
  await action(page, 'Continue as Owner / Manager').click();
  await ready(page, 'Authorize and release');
  await action(page, 'Authorize and release').click();
  await expect(screen(page).getByTestId('invoice')).toContainText('cannot be released again');
  await expect(action(page, 'Authorize and release')).toHaveCount(0);
  await short(page);

  await open(page, 'History');
  await expect(screen(page).getByTestId('audit')).toContainText('nothing was sent');
  await back(page, 'REQ-2041');
  await expect(title(page)).toHaveText('REQ-2041');
  await page.reload();
  await expect(screen(page).getByTestId('invoice-total')).toHaveText(total);
});

test('secondary actions stay reachable from the job rows', async ({ page }) => {
  await page.goto('./app/dashboard');
  await jumpTo(page, 'scheduled');
  await open(page, 'Customer request');
  await expect(screen(page).getByTestId('reader')).toContainText('Drafted reply');
  await back(page, 'REQ-2041');
  await open(page, 'Scope and estimate');
  await expect(action(page, 'Edit scope')).toBeVisible();
  await asRole(page, 'foreman');
  await action(page, 'Revise inspection').click();
  await settled(page, 'Site inspection');
  await back(page, 'Scope and estimate');
  await back(page, 'REQ-2041');
  await asRole(page, 'owner');
  await open(page, 'Schedule and crew');
  await expect(screen(page).getByTestId('scheduling')).toContainText('Change the schedule');

  await jumpTo(page, 'dispatched');
  await open(page, 'Schedule and crew');
  await expect(action(page, 'Open revision')).toBeVisible();

  await jumpTo(page, 'in_progress');
  await asRole(page, 'foreman');
  await action(page, 'Add crew time').click();
  await expect(page.getByLabel('Crew member')).toBeVisible();
  await button(page, 'Done').click();

  await jumpTo(page, 'submitted');
  await asRole(page, 'owner');
  await expect(action(page, 'Close job')).toBeVisible();
});

test('a crew member sees where, when and what on the first screen', async ({ page }) => {
  await page.goto('./app/dashboard');
  await jumpTo(page, 'dispatched');
  await asRole(page, 'employee');
  await page.goto('./app/dashboard');
  const assignment = screen(page).getByTestId('assignment');
  await expect(assignment).toContainText('1400 Commons Parkway');
  await expect(assignment).toContainText('07:00');
  await expect(action(page, 'View job')).toBeInViewport({ ratio: 0.99 });
  await expect(screen(page).getByText('$')).toHaveCount(0);
  await expect(screen(page).getByText('Invoice')).toHaveCount(0);
});

test('the homepage launch opens the job and keeps its progress', async ({ page }) => {
  await page.goto('./');
  await button(page, /Launch Interactive Demo/)
    .first()
    .click();
  await settled(page, 'REQ-2041');
  await action(page, 'Analyze request').click();
  await page.goto('./');
  await button(page, /Launch Interactive Demo/)
    .first()
    .click();
  // The launch button hands over to whoever has the next step.
  await ready(page, 'Record inspection');
});

test('a different crew can still clock in', async ({ page }) => {
  await page.goto('./app/dashboard');
  await jumpTo(page, 'scheduled');
  await action(page, 'Confirm locate').click();
  await screen(page).locator('ion-item').filter({ hasText: 'Crew' }).filter({ hasNotText: 'Schedule' }).click();
  await page.getByLabel('Devon Brooks').uncheck();
  await button(page, 'Done').click();
  await action(page, 'Dispatch job').click();
  await asRole(page, 'employee');
  await expect(screen(page).getByTestId('field')).toBeVisible();
});

test('a second tab cannot overwrite newer work', async ({ page, context }) => {
  await page.goto('./app/dashboard');
  await jumpTo(page, 'approved');
  const other = await context.newPage();
  await other.goto('./app/jobs/job-2041');
  await action(page, 'Record acceptance').click();
  await action(page, 'Confirm schedule').click();
  await expect(action(other, 'Dispatch job')).toBeVisible();
  await asRole(other, 'foreman');
  await page.reload();
  await expect(screen(page).getByTestId('dispatch')).toBeVisible();
});

test('reset returns to the start as the Owner', async ({ page }) => {
  await page.goto('./app/dashboard');
  await jumpTo(page, 'completed');
  await asRole(page, 'accounting');
  const panel = await openDemoControls(page);
  await panel.getByRole('button', { name: 'Reset demonstration data' }).click();
  await button(page, 'Reset').click();
  await settled(page, 'Home');
  await expect(screen(page).getByTestId('guide')).toContainText('Start guided demo');
  await expect(screen(page).locator('ion-button.m-role')).toContainText('Owner');
});

test('header controls do not overlap and are easy to hit', async ({ page }) => {
  await page.goto('./app/jobs/job-2040');
  const role = (await screen(page).getByRole('button', { name: 'Demo controls' }).boundingBox())!;
  const heading = (await title(page).boundingBox())!;
  const arrow = (await screen(page).locator('ion-back-button').boundingBox())!;
  expect(arrow.x + arrow.width).toBeLessThanOrEqual(heading.x + 1);
  expect(heading.x + heading.width).toBeLessThanOrEqual(role.x + 1);
  for (const box of [role, arrow]) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
  for (const tab of await page.locator('ion-tab-button').all())
    expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await screen(page).locator('ion-button.m-role').click();
  const close = page.locator('ion-modal ion-header ion-button').filter({ hasText: 'Close' });
  await expect.poll(async () => (await close.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
});

test('tabs, More and back move between screens', async ({ page }) => {
  await page.goto('./app/dashboard');
  await page.locator('ion-tab-button').filter({ hasText: 'Schedule' }).click();
  await expect(title(page)).toHaveText('Schedule');
  await page.locator('ion-tab-button').filter({ hasText: 'More' }).click();
  await open(page, 'Equipment');
  await expect(title(page)).toHaveText('Equipment');
  await back(page, 'More');
  await expect(title(page)).toHaveText('More');
  await expect(page.locator('ion-tab-button svg')).toHaveCount(5);
  await screen(page).locator('ion-item').filter({ hasText: 'Product homepage' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('From request to revenue.');
});

test('list screens are short, fit the width and lead to the job', async ({ page }) => {
  await page.goto('./app/dashboard');
  await jumpTo(page, 'owner_review');
  const lists = ['dashboard', 'inbox', 'jobs', 'estimates', 'approvals', 'schedule', 'workforce', 'equipment'];
  for (const path of [...lists, 'suppliers', 'invoices', 'financials']) {
    await page.goto(`./app/${path}`);
    await expect(screen(page).getByRole('heading', { level: 1 })).toBeAttached();
    await expectNoSidewaysScroll(page);
    expect(await screens(page)).toBeLessThanOrEqual(path === 'workforce' || path === 'approvals' ? 2.5 : 2);
  }

  await page.goto('./app/estimates');
  await screen(page).locator('ion-item').filter({ hasText: 'Northfield' }).click();
  await settled(page, 'Scope and estimate');
  await expect(screen(page)).toContainText('Revision history');

  await page.goto('./app/invoices');
  await screen(page).locator('ion-item').filter({ hasText: 'Maple Ridge' }).click();
  await settled(page, 'Invoice');
  await expect(screen(page).getByTestId('invoice')).toContainText('Released');

  await page.goto('./app/workforce');
  await screen(page).locator('summary').filter({ hasText: 'Jordan Hale' }).click();
  await screen(page)
    .getByRole('link', { name: /REQ-2038/ })
    .click();
  await settled(page, 'REQ-2038');
});

test('partial production is accepted, and only the Owner can close early with a reason', async ({ page }) => {
  await partialDay(page);
  await asRole(page, 'foreman');
  await verifyAll(page);
  await expect(screen(page).getByTestId('reports')).toContainText('10 of 84');
  await expect(screen(page).getByTestId('reports')).toContainText('Outstanding loads74');
  await asRole(page, 'owner');
  await expect(screen(page).getByTestId('shortfalls')).toContainText('10 of 84 truck loads verified');
  await expect(screen(page).getByTestId('follow-up')).toBeVisible();
  await action(page, 'Close early').click();
  await expect(page.getByRole('alert')).toContainText('outstanding');
  await page.getByLabel('Reason for closing early').fill('Customer accepted the smaller excavation');
  await action(page, 'Close early').click();
  await ready(page, 'Continue as Accounting');
});
