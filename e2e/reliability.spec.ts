import { asRole, button, desktopOnly, expect, jumpTo, partialDay, resumeGuided, test, verifyAll } from './helpers';

test('a directly loaded app route has a working guide button and menu', async ({ page, isMobile }) => {
  desktopOnly(page);
  await page.goto('app/dashboard');
  const start = button(page, 'Start guided demo');
  await expect.poll(async () => (await start.boundingBox())?.width ?? 0).toBeGreaterThan(80);
  if (isMobile) await button(page, 'More').click();
  await expect(page.getByRole('link', { name: 'Equipment' })).toBeInViewport();
});

test('header controls do not overlap', async ({ page }) => {
  desktopOnly(page);
  await page.goto('app/financials');
  const role = (await page.getByLabel('Active role').boundingBox())!;
  const title = await page.getByTestId('app-title').boundingBox();
  if (title) expect(title.x + title.width).toBeLessThanOrEqual(role.x + 1);
});

test('the field view button works for a first-time visitor', async ({ page }) => {
  await page.goto('./');
  await button(page, 'Open the field employee view').click();
  await expect(page.getByTestId('field')).toBeVisible();
  await page.goto('./');
  await page
    .getByRole('button', { name: /Launch Interactive Demo/ })
    .first()
    .click();
  await expect(page.getByTestId('field')).toBeVisible();
});

test('dispatching a different crew still leaves someone who can clock in', async ({ page }) => {
  desktopOnly(page);
  await page.goto('app/dashboard');
  await jumpTo(page, 'scheduled');
  await button(page, 'Confirm locate').click();
  await page.getByLabel('Devon Brooks').uncheck();
  await button(page, 'Dispatch job').click();
  await page.getByLabel('Active role').selectOption('employee');
  await expect(page.getByTestId('field')).toBeVisible();
});

test('partly damaged saved data recovers instead of blanking', async ({ page }) => {
  await page.goto('app/dashboard');
  await jumpTo(page, 'approved');
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('herops-demo')!);
    saved.state.data.jobs.find((job: { id: string }) => job.id === 'job-2041').analysis = {};
    localStorage.setItem('herops-demo', JSON.stringify(saved));
  });
  await page.goto('app/jobs/job-2041');
  await expect(page.getByText('Saved demo data could not be read')).toBeVisible();
});

test('saved data from an older version is replaced with a notice', async ({ page }) => {
  await page.goto('./app/dashboard');
  await page.evaluate(() =>
    localStorage.setItem('herops-demo', JSON.stringify({ version: 1, state: { role: 'owner', data: {} } })),
  );
  await page.reload();
  await expect(page.getByText('The demo was updated, so your saved changes were reset')).toBeVisible();
  await expect(page.getByText('could not be read')).toHaveCount(0);
});

test('a second tab cannot overwrite newer work', async ({ page, context }) => {
  desktopOnly(page);
  await page.goto('app/dashboard');
  await jumpTo(page, 'approved');
  const other = await context.newPage();
  await other.goto('app/jobs/job-2041');
  await button(page, 'Record acceptance').click();
  await button(page, 'Confirm schedule').click();
  await expect(other.getByTestId('guide')).toContainText('Dispatch crew');
  await other.getByLabel('Active role').selectOption('foreman');
  await page.reload();
  await expect(page.getByTestId('guide')).toContainText('Dispatch crew');
});

test('every navigation icon is drawn on a directly loaded page', async ({ page }) => {
  desktopOnly(page);
  await page.goto('app/dashboard');
  await expect(page.locator('.ops-nav svg')).toHaveCount(5);
  await expect(page.locator('.side-inner svg')).not.toHaveCount(0);
});

test('partial production is accepted, and only the Owner can close early with a reason', async ({ page }) => {
  desktopOnly(page);
  await partialDay(page);
  await asRole(page, 'foreman');
  await verifyAll(page);
  await expect(page.getByTestId('reports')).toContainText('10 of 84');
  await expect(page.getByTestId('close-job')).toHaveCount(0);
  await asRole(page, 'owner');
  await expect(page.getByTestId('shortfalls')).toContainText('10 of 84 truck loads verified');
  await expect(page.getByTestId('follow-up')).toBeVisible();
  await button(page, 'Close early').click();
  await expect(page.getByRole('alert')).toContainText('outstanding');
  await page.getByLabel('Reason for closing early').fill('Customer accepted the smaller excavation');
  await button(page, 'Close early').click();
  await expect(page.getByTestId('guide')).toContainText('step 11 of 13');
});

test('several people partly finish a job, the Owner reassigns and schedules the rest, and it closes normally', async ({
  page,
}) => {
  desktopOnly(page);
  await partialDay(page);
  await asRole(page, 'foreman');
  await verifyAll(page);
  await asRole(page, 'owner');
  // Day one fell 8 loads short of what was assigned; those loads are unassigned until the Owner schedules them.
  await expect(page.getByTestId('reports')).toContainText('Outstanding loads74');
  await page.getByLabel('Loads to assign').fill('8');
  await page.getByLabel('Marisol Reyes').check();
  await button(page, 'Assign follow-up').click();
  await expect(page.getByTestId('reassign')).toContainText('Marisol Reyes');
  // Hand one of Jordan Hale's days to another person.
  await page.getByLabel(/^Move Jordan Hale 2026-12-18 to/).selectOption({ label: 'Marisol Reyes' });
  await button(page, /^Move Jordan Hale 2026-12-18/).click();
  await expect(page.getByTestId('reassign')).not.toContainText('Jordan Hale · 2026-12-18');
  await expect(page.getByTestId('assignment-history')).toContainText(
    'Jordan Hale · Fri, Dec 18 · moved to Marisol Reyes',
  );
  // The presenter turns on the guided demo, and the Foreman view fills in the rest of the crew.
  await resumeGuided(page);
  await asRole(page, 'foreman');
  await verifyAll(page);
  await asRole(page, 'owner');
  await expect(page.getByTestId('guide')).toContainText('step 10 of 13');
  await button(page, 'Close job').click();
  await expect(page.getByTestId('guide')).toContainText('step 11 of 13');
});
