import {
  asRole,
  button,
  desktopOnly,
  expect,
  isPhone,
  jumpTo,
  partialDay,
  resumeGuided,
  settled,
  test,
  verifyAll,
} from './helpers';

test('quota missed: the employee sees the shortfall, the Foreman verifies it, the Owner is told to schedule the rest', async ({
  page,
}) => {
  desktopOnly(page);
  await partialDay(page, true);

  // The quota is the first thing on the field screen, with the date and person it applies to.
  const quota = page.getByTestId('quota');
  await expect(quota).toContainText('Devon Brooks');
  await expect(quota.getByTestId('quota-completed')).toHaveText('10');
  await expect(quota.getByTestId('quota-remaining')).not.toHaveText('0');
  await expect(quota).toContainText('% of your assigned work completed');

  // Continuing as Foreman fills in the simulated crew; nothing is verified for the Foreman.
  await asRole(page, 'foreman');
  await expect(page.getByTestId('guide')).toContainText('Verify');
  await verifyAll(page);

  // Meeting a quota is not completing the job: the guide now points at the outstanding balance and its owner.
  const guide = page.getByTestId('guide');
  await expect(guide).toContainText('Schedule the remaining');
  await expect(guide).toContainText('loads verified');
  await expect(guide).toContainText('Owner / Manager');
  await expect(button(page, 'Continue as Owner / Manager')).toBeVisible();
});

test('the report form shows what would remain and offers both demonstration paths', async ({ page }) => {
  desktopOnly(page);
  await page.goto('./app/dashboard');
  await jumpTo(page, 'in_progress');
  await asRole(page, 'employee');
  // Outside the guided demo there are no shortcuts.
  await expect(page.getByTestId('demo-paths')).toHaveCount(0);
  await resumeGuided(page);

  const paths = page.getByTestId('demo-paths');
  await expect(paths).toBeVisible();
  const preview = page.getByTestId('remaining-preview');
  await expect(preview).toContainText('Assigned');

  await paths.getByRole('button', { name: /^Demo: quota met/ }).click();
  await expect(preview).toContainText('0 of');
  await paths.getByRole('button', { name: /^Demo: quota missed/ }).click();
  await expect(preview).toContainText(/\d+ of \d+ loads would remain/);
  await expect(preview).not.toContainText('0 of');

  // Earlier days are history, kept out of the way until asked for.
  await expect(page.getByTestId('my-history')).not.toHaveAttribute('open', '');
});

test('on a phone the employee sees the quota first, on Today and on the job', async ({ page }) => {
  test.skip(!isPhone(page), 'phone screens');
  await page.goto('./app/dashboard');
  await jumpTo(page, 'in_progress');
  await asRole(page, 'employee');
  await page.goto('./app/dashboard');
  const today = await settled(page, 'Today');
  const quota = today.getByTestId('quota');
  await expect(quota).toBeVisible();
  await expect(quota).toContainText('Assigned');
  await expect(quota).toContainText('Remaining');
  // The quota sits above the assignment card and the action buttons.
  const q = (await quota.boundingBox())!;
  const card = (await today.getByTestId('assignment').boundingBox())!;
  expect(q.y).toBeLessThan(card.y);
});
