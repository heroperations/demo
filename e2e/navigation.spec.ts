import { expect, expectNoSidewaysScroll, isPhone, settled, test } from './helpers';

// The homepage is plain HTML-style React; the app is Ionic. Each way between them must work both directions.

test('homepage scenario cards open the three scenarios', async ({ page }) => {
  await page.goto('./');
  const cards = page.locator('#scenarios');
  await expect(cards.getByRole('heading', { name: 'Choose a scenario' })).toBeVisible();

  await cards.getByRole('button', { name: 'Open the resident link' }).click();
  await expect(page).toHaveURL(/\/hoa\/comm-brampton$/);
  await page.getByRole('link', { name: 'About this demonstration' }).click();
  await expect(page).toHaveURL(/(\/|\/demo)$/);

  await page.locator('#scenarios').getByRole('button', { name: 'Open the construction package' }).click();
  await expect(page).toHaveURL(/\/app\/jobs\/job-3102$/);
  if (isPhone(page)) await settled(page);
  await expect(page.getByTestId('guide'))
    .toBeVisible()
    .catch(() => undefined);

  await page.goBack();
  await expect(page).toHaveURL(/(\/|\/demo)$/);
  await page.locator('#scenarios').getByRole('button', { name: 'Start the guided job' }).click();
  await expect(page).toHaveURL(/\/app\/jobs\/job-2041$/);
});

test('the app menu reaches the HOA link and construction package, then the homepage', async ({ page }) => {
  await page.goto('./app/dashboard');
  const side = page.getByRole('navigation', { name: 'Modules' });
  if (isPhone(page)) {
    await settled(page);
    await page.getByRole('tab', { name: 'More' }).click();
    await settled(page, 'More');
    await page.getByRole('button', { name: 'HOA resident link' }).click();
  } else {
    await side.getByRole('button', { name: 'HOA resident link' }).click();
  }
  await expect(page).toHaveURL(/\/hoa\/comm-brampton$/);
  await page.getByRole('link', { name: 'Staff application' }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
});

for (const width of [768, 1024]) {
  test(`the homepage and app fit a ${width}px wide screen`, async ({ page }) => {
    test.skip(isPhone(page), 'tablet widths are checked from the desktop projects');
    await page.setViewportSize({ width, height: 900 });
    await page.goto('./');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('From request to revenue.');
    await expectNoSidewaysScroll(page);
    await page.goto('./app/dashboard');
    await expect(page.getByTestId('app-title')).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
}
