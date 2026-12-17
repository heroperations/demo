import { asRole, button, desktopOnly, expect, expectNoSidewaysScroll, jumpTo, openDemoControls, test } from './helpers';

const MODULES = [
  ['dashboard', 'Executive dashboard'],
  ['inbox', 'AI inbox'],
  ['jobs', 'Jobs'],
  ['estimates', 'Estimates'],
  ['approvals', 'Approvals'],
  ['schedule', 'Scheduling'],
  ['workforce', 'Workforce'],
  ['equipment', 'Equipment'],
  ['suppliers', 'Materials and suppliers'],
  ['invoices', 'Invoicing'],
  ['financials', 'Financial reporting'],
  ['opportunities', 'Business opportunities'],
  ['roadmap', 'Product roadmap'],
] as const;

test('homepage loads, scrolls and links into the product', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('From request to revenue.');
  await expectNoSidewaysScroll(page);
  const roadmap = page.getByRole('heading', { name: 'Roadmap', exact: true });
  await roadmap.scrollIntoViewIfNeeded();
  await expect(roadmap).toBeInViewport();
  await page.getByRole('link', { name: 'Explore HerOps' }).last().click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
});

test('homepage navigation scrolls to a section', async ({ page, isMobile }) => {
  await page.goto('./');
  if (isMobile) await button(page, 'Open navigation').click();
  await page.getByRole('navigation', { name: 'Product' }).getByRole('button', { name: 'Automation' }).click();
  await expect(page.getByRole('heading', { name: 'Intelligent automation, human decisions' })).toBeInViewport();
});

test('every module link on the homepage opens its view', async ({ page }) => {
  for (const [path, label] of MODULES.filter(([path]) => path !== 'roadmap')) {
    await page.goto('./');
    await page
      .locator('#platform')
      .getByRole('link')
      .filter({ has: page.getByRole('heading', { name: label, exact: true }) })
      .click();
    await expect(page).toHaveURL(new RegExp(`/app/${path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
});

test('direct links resolve, fit the screen and survive refresh', async ({ page }) => {
  for (const [path] of MODULES) {
    await page.goto(`./app/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoSidewaysScroll(page);
  }
  await page.reload();
  await expect(page).toHaveURL(/\/app\/roadmap$/);
  await page.goto('./dashboard');
  await expect(page).toHaveURL(/\/app\/dashboard$/);
});

test('navigation reaches modules and returns home', async ({ page, isMobile }) => {
  desktopOnly(page);
  await page.goto('./app/dashboard');
  const primary = page.getByRole('navigation', { name: 'Primary' });
  const side = page.getByRole('navigation', { name: 'Modules' });
  if (isMobile) {
    await primary.getByRole('link', { name: 'Schedule' }).click();
    await expect(page).toHaveURL(/\/app\/schedule$/);
    await primary.getByRole('button', { name: 'More' }).click();
  } else {
    await expect(primary).toBeHidden();
  }
  await side.getByRole('link', { name: 'Equipment' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Equipment' })).toBeVisible();
  if (isMobile) await primary.getByRole('button', { name: 'More' }).click();
  await side.getByRole('link', { name: 'HerOps.' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('From request to revenue.');
});

test('roles limit what is visible', async ({ page }) => {
  await page.goto('./app/financials');
  await asRole(page, 'employee');
  await expect(page.getByText('does not include this area')).toBeVisible();
  await page.goto('./app/jobs/job-2040');
  await expect(page.getByText('This job is not assigned to you.')).toBeVisible();
  await asRole(page, 'accounting');
  await expect(page.getByText('once its completion is approved')).toBeVisible();
});

test('the Estimator sees pricing areas but not invoicing', async ({ page }) => {
  await page.goto('./app/estimates');
  await asRole(page, 'estimator');
  await expect(page.getByText('does not include this area')).toBeHidden();
  await page.goto('./app/invoices');
  await expect(page.getByText('does not include this area')).toBeVisible();
});

test('a simulated request arrives in the inbox and can be analyzed', async ({ page }) => {
  await page.goto('./app/inbox');
  await button(page, 'Simulate incoming request').click();
  await page.getByRole('link', { name: /Building pad at Northfield Commons/ }).click();
  await button(page, 'Analyze request').click();
  await expect(page.getByTestId('analysis')).toBeVisible();
});

test('the dispatched employee sees the job', async ({ page }) => {
  desktopOnly(page);
  await page.goto('./app/dashboard');
  await jumpTo(page, 'dispatched');
  await asRole(page, 'employee');
  await page.goto('./app/dashboard');
  await expect(page.getByRole('link', { name: /REQ-2041/ })).toBeVisible();
});

test('field employees never see money on a finished job', async ({ page }) => {
  await page.goto('./app/dashboard');
  await jumpTo(page, 'released');
  await asRole(page, 'employee');
  await expect(page.getByTestId('office')).toBeVisible();
  await expect(page.getByTestId('invoice')).toHaveCount(0);
  await expect(page.getByText('$')).toHaveCount(0);
});

test('stage jumps load working states and reset restores the start', async ({ page }) => {
  desktopOnly(page);
  await page.goto('./app/dashboard');
  await jumpTo(page, 'completed');
  await expect(page.getByTestId('guide')).toContainText('step 10 of 12');
  await asRole(page, 'accounting');
  await button(page, 'Prepare invoice').click();
  await expect(page.getByTestId('invoice')).toContainText('Draft');
  await jumpTo(page, 'received');
  await expect(page.getByTestId('guide')).toContainText('step 1 of 12');

  await openDemoControls(page);
  await button(page, 'Reset demonstration data').click();
  await button(page, 'Reset').click();
  await expect(page.getByTestId('guide')).toContainText('Start guided demo');
  await expect(page.getByLabel('Active role')).toHaveValue('owner');
  await page.reload();
  await expect(page.getByTestId('guide')).toContainText('Start guided demo');
});

test('damaged saved data recovers to the starting data', async ({ page }) => {
  await page.goto('./app/dashboard');
  await page.evaluate(() => localStorage.setItem('herops-demo', '{broken'));
  await page.reload();
  await expect(page.getByText('could not be read')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Executive dashboard' })).toBeVisible();
});

test('job screens fit the viewport at every stage', async ({ page }) => {
  await page.goto('./app/dashboard');
  for (const stage of ['estimated', 'approved', 'scheduled', 'in_progress', 'submitted', 'released']) {
    await jumpTo(page, stage);
    await expectNoSidewaysScroll(page);
  }
});
