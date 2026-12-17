import { asRole, button, desktopOnly, expect, test } from './helpers';

test('a work package shows its project, documents and blocker, and the Owner can resolve it', async ({ page }) => {
  desktopOnly(page);
  await page.goto('./app/jobs/job-2042');
  const project = page.getByTestId('project');
  await expect(project).toContainText('Holloway Phase 2 (sample)');
  await expect(project).toContainText('Work package 2 of 2');
  await expect(project).toContainText('Critical blocker');
  await expect(project).toContainText('Outfall elevation not confirmed');
  await expect(project).toContainText('Documents on record (2)');

  await project.getByLabel('How was it resolved?').fill('Engineer confirmed the elevation');
  await button(page, 'Resolve blocker').click();
  await expect(project).toContainText('No open blockers');
});

test('the field crew does not see project records', async ({ page }) => {
  desktopOnly(page);
  await page.goto('./app/jobs/job-2042');
  await asRole(page, 'employee');
  await expect(page.getByTestId('project')).toHaveCount(0);
});
