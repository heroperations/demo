import { expect, test } from '@playwright/test';

test('redirects the root to the dashboard', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('app-title')).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('supports direct navigation to a route', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page.getByTestId('app-title')).toBeVisible();
});
