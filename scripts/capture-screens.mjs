// Recaptures the homepage screenshots from the running app.
// Usage: npm run dev (in another terminal), then: node scripts/capture-screens.mjs [baseUrl]
import { chromium } from '@playwright/test';

const base = (process.argv[2] ?? 'http://localhost:5173/').replace(/\/?$/, '/');
const out = new URL('../public/assets/screens/', import.meta.url).pathname;
const browser = await chromium.launch();

/** Loads sample data at a stage through the demo tools, the same way a presenter would. */
async function loadStage(page, stage, phone) {
  await page.goto(`${base}app/dashboard`);
  if (phone) {
    await page
      .locator('ion-router-outlet > .ion-page:not(.ion-page-hidden)')
      .getByRole('button', { name: /^Change role/ })
      .click();
    await page.getByRole('button', { name: 'Demo tools', exact: true }).click();
  } else {
    await page.getByRole('button', { name: 'Demo tools', exact: true }).click();
  }
  const panel = page.getByTestId('demo-panel');
  await panel.getByLabel('Workflow stage').selectOption(stage);
  await panel.getByRole('button', { name: 'Load stage', exact: true }).click();
  await page.getByRole('button', { name: 'Replace', exact: true }).click();
  await panel.waitFor({ state: 'hidden' });
}

// Desktop: the Owner home with decisions waiting. 1200x760 at 1.5x is 1800x1140.
{
  const context = await browser.newContext({ viewport: { width: 1200, height: 760 }, deviceScaleFactor: 1.5 });
  const page = await context.newPage();
  await loadStage(page, 'estimated', false);
  await page.goto(`${base}app/dashboard`);
  await page.getByTestId('app-title').waitFor();
  await page.screenshot({ path: `${out}dashboard.png` });

  // The request reader on a freshly received job, as an element capture.
  await loadStage(page, 'analyzed', false);
  const reader = page.getByTestId('reader');
  await reader.waitFor();
  await reader.screenshot({ path: `${out}reader.png` });
  await context.close();
}

// Phone: the field employee's day. 390x780 at 2x is 780x1560.
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await loadStage(page, 'in_progress', true);
  const screen = () => page.locator('ion-router-outlet > .ion-page:not(.ion-page-hidden)');
  // A fresh load leaves one screen, so the role button is unambiguous.
  await page.goto(`${base}app/dashboard`);
  await screen()
    .getByRole('button', { name: /^Change role/ })
    .click();
  await page.getByRole('button', { name: 'Field Employee', exact: true }).click();
  await page.locator('ion-action-sheet').waitFor({ state: 'hidden' });
  await page.goto(`${base}app/dashboard`);
  await screen().getByTestId('assignment').waitFor();
  await page.screenshot({ path: `${out}field.png` });
  await context.close();
}

await browser.close();
