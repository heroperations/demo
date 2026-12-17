import type { Page } from '@playwright/test';
import { resolve } from 'node:path';

import { button, desktopOnly, expect, openDemoControls, test } from './helpers';

const SAMPLES = resolve(process.cwd(), 'public/samples/alder-bend');

test.beforeEach(async ({ page }) => {
  desktopOnly(page);
  await page.goto('./app/dashboard');
});

async function deliver(page: Page, label: string): Promise<void> {
  const panel = await openDemoControls(page);
  await panel.getByRole('button', { name: label, exact: true }).click();
  await expect(page).toHaveURL(/jobs\/job-3102/);
}

test('the simulated email delivers a fictional project, and analysis is prepared and labelled', async ({ page }) => {
  await deliver(page, 'Simulate construction email with attachments');
  const project = page.getByTestId('project');
  await expect(project).toContainText('Alder Bend Estates Phase 4 (fictional)');
  await expect(project).toContainText('Work package 2 of 4');
  await expect(project).toContainText('Documents on record (9)');
  await expect(project.getByTestId('doc-status').first()).toHaveText('Recognised, not analyzed yet');
  await expect(project.getByTestId('findings')).toHaveCount(0);

  await button(page, 'Run prepared analysis (simulated)').click();
  const findings = project.getByTestId('findings');
  await expect(findings).toContainText('Prepared analysis. Simulated');
  await expect(findings).toContainText('Excavation quantity differs across three sources');
  await expect(findings).toContainText('8,150 CY');
  await expect(findings).toContainText('9,370 CY');
  await expect(findings).toContainText('about 12,640 CY');
  await expect(findings).toContainText('Workbook total includes a broken cell reference');
  await expect(project.getByTestId('doc-status').first()).toHaveText('Prepared analysis. Simulated');
  await expect(project).toContainText('Critical blocker');

  // A document can be viewed in the app and downloaded.
  await project.getByRole('button', { name: 'View Owner earthwork bid sheet' }).click();
  await expect(project.getByTestId('document-view')).toContainText('FICTIONAL, FOR DEMONSTRATION ONLY');
  await project.getByTestId('sample-downloads').locator('summary').click();
  await expect(project.getByRole('link', { name: '02-owner-earthwork-bid-sheet.pdf' })).toBeVisible();
});

test('a reviewer resolves a finding in writing, and its blocker clears with it', async ({ page }) => {
  await deliver(page, 'Simulate construction email with attachments');
  await button(page, 'Run prepared analysis (simulated)').click();
  const project = page.getByTestId('project');
  for (const key of ['excavation-quantity', 'plan-identifiers', 'import-quantity', 'workbook-reference']) {
    await project.getByRole('button', { name: `Resolve finding: ${key}` }).waitFor();
  }
  // An empty resolution is refused.
  await project.getByRole('button', { name: 'Resolve finding: excavation-quantity' }).click();
  await expect(page.getByText(/how it was resolved/i).first()).toBeVisible();

  const finding = project.getByTestId('finding').filter({ hasText: 'Excavation quantity differs' });
  await finding.getByLabel(/How is this resolved/).fill('Use the site measurement for this package.');
  await finding.getByRole('button', { name: /Resolve finding/ }).click();
  await expect(finding).toContainText('Resolution: Use the site measurement for this package.');
  await expect(project.getByTestId('findings')).toContainText('10 open of 13');
  await expect(project).not.toContainText('Excavation quantity differs across three sources · open');
  await expect(project.getByText('Critical blocker:')).toHaveCount(3);
});

test('a sample file attached by hand is recognised, and any other file is never analyzed', async ({ page }) => {
  await deliver(page, 'Simulate construction email, attach by hand');
  const project = page.getByTestId('project');
  await expect(project).toContainText('Documents on record (0)');

  await project.getByLabel('Attach a document').setInputFiles(resolve(SAMPLES, '02-owner-earthwork-bid-sheet.pdf'));
  await expect(project).toContainText('Documents on record (1)');
  await expect(project.getByTestId('doc-status').first()).toHaveText('Recognised, not analyzed yet');

  await project.getByLabel('Attach a document').setInputFiles({
    name: 'my-own-notes.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 not a sample'),
  });
  await expect(project).toContainText('Documents on record (2)');
  await expect(project.getByTestId('doc-status').nth(1)).toHaveText('Attached. Not analyzed.');

  await button(page, 'Run prepared analysis (simulated)').click();
  await expect(project.getByTestId('doc-status').nth(0)).toHaveText('Prepared analysis. Simulated');
  await expect(project.getByTestId('doc-status').nth(1)).toHaveText('Attached. Not analyzed.');
});
