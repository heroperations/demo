import { asRole, button, desktopOnly, expect, partialDay, resumeGuided, test, verifyAll } from './helpers';

test('targets can be adjusted, history is kept, and the guided demo simulates only the rest of the crew', async ({
  page,
}) => {
  desktopOnly(page);
  await partialDay(page);

  // Management moves loads between the two people on day two; the day's total stays at 36.
  await asRole(page, 'owner');
  await expect(page.getByTestId('workload')).toContainText('Planned 36');
  const day2 = page.getByTestId('targets').locator('label', { hasText: '2026-12-18' }).locator('input');
  await day2.nth(0).fill('10');
  await day2.nth(1).fill('20');
  await button(page, 'Adjust targets for 2026-12-18').click();
  await expect(page.getByRole('alert')).toContainText('total must stay 36');
  await day2.nth(1).fill('26');
  await button(page, 'Adjust targets for 2026-12-18').click();
  await expect(page.getByTestId('assignment-history')).toContainText('target changed from 18 to');

  // Not guided yet, so the Foreman view adds nothing.
  await asRole(page, 'foreman');
  await expect(page.getByTestId('roster')).toBeVisible();
  await expect(page.getByTestId('roster').locator('.badge', { hasText: /^Simulated$/ })).toHaveCount(0);
  await expect(page.getByTestId('roster')).toContainText('Not started');

  // Guided demo on: Continue as Foreman simulates everyone who did nothing by hand.
  await asRole(page, 'owner');
  await resumeGuided(page);
  await asRole(page, 'foreman');
  const roster = page.getByTestId('roster');
  const badge = roster.locator('.badge', { hasText: /^Simulated$/ });
  await expect(badge.first()).toBeVisible();
  const rows = await roster.locator('li').count();
  const simulated = await badge.count();
  expect(simulated).toBeGreaterThan(0);
  expect(simulated).toBeLessThan(rows);
  // Nothing was approved on anyone's behalf.
  await expect(page.getByRole('button', { name: /^Verify / }).first()).toBeVisible();
  await expect(page.getByTestId('guide')).toContainText('step 9 of 13');

  // Visiting again creates nothing new.
  await asRole(page, 'owner');
  await asRole(page, 'foreman');
  await expect(roster.locator('li')).toHaveCount(rows);
  await expect(badge).toHaveCount(simulated);

  // The Foreman records an issue, returns one report and verifies the rest one at a time.
  await page.getByLabel('Describe the issue or the work left incomplete').fill('Soft ground at the north corner');
  await button(page, 'Record issue').click();
  await expect(page.getByTestId('issues')).toContainText('Soft ground at the north corner');
  await verifyAll(page);
  // Partial production is accepted without an override; the shortfall stays outstanding for management to schedule.
  await expect(page.getByRole('button', { name: /^Verify / })).toHaveCount(0);
  await expect(page.getByTestId('reports')).toContainText('Outstanding loads');
  await expect(page.getByTestId('guide')).toContainText('step 9 of 13');
});
