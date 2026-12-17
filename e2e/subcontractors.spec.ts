import { asRole, button, desktopOnly, expect, isPhone, jumpTo, settled, test } from './helpers';

test('the Owner compares simulated bids and gives approved work to a subcontractor', async ({ page }) => {
  desktopOnly(page);
  await page.goto('./app/dashboard');
  await jumpTo(page, 'approved');
  await page.goto('./app/subcontractors');
  await expect(page.getByRole('heading', { level: 1, name: 'Subcontractors' })).toBeVisible();
  await expect(page.getByText('Redline Haul & Grade').first()).toBeVisible();

  await button(page, 'Request bids for REQ-2041').click();
  const bids = page.getByTestId('bids-job-2041');
  await expect(bids).toContainText('Simulated bid');
  await expect(bids.getByRole('button', { name: /^Select / })).toHaveCount(2);

  await bids.getByRole('button', { name: 'Select Cedar Ridge Earthworks' }).click();
  const given = page.getByTestId('outsourcing-given');
  await expect(given).toContainText('Cedar Ridge Earthworks');
  await expect(given).toContainText('Foreman still verifies');

  await given.getByRole('link', { name: /REQ-2041/ }).click();
  await expect(page.getByTestId('outsourced')).toContainText('Cedar Ridge Earthworks');
});

test('only management sees the Subcontractors module', async ({ page }) => {
  desktopOnly(page);
  await page.goto('./app/subcontractors');
  await asRole(page, 'foreman');
  await expect(page.getByText('does not include this area')).toBeVisible();
});

test('on a phone, Subcontractors is listed under More for the Owner', async ({ page }) => {
  test.skip(!isPhone(page), 'phone screens');
  await page.goto('./app/more');
  const screen = await settled(page, 'More');
  await expect(screen.getByRole('link', { name: 'Subcontractors' })).toBeVisible();
});
