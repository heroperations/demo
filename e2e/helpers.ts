import { expect, type Locator, type Page, test as base } from '@playwright/test';

/** Fails any test that raises a page error, logs a console error, or calls an outside host. */
export const test = base.extend<{ guard: void }>({
  guard: [
    async ({ page, baseURL, browserName }, use) => {
      const problems: string[] = [];
      const origin = new URL(baseURL!).origin;
      await page.route('**/*', (route) => {
        const url = route.request().url();
        if (url.startsWith(origin)) return route.continue();
        problems.push(`external request: ${url}`);
        return route.abort();
      });
      page.on('pageerror', (error) => {
        // WebKit reports this when a test leaves a page while a lazy chunk is still loading.
        if (browserName === 'webkit' && error.message.includes('Importing a module script failed')) return;
        problems.push(`page error: ${error.message}`);
      });
      page.on('console', (message) => {
        // The Pages fallback answers deep links with status 404 by design.
        if (message.type() === 'error' && !message.text().includes('status of 404')) {
          problems.push(`console: ${message.text()}`);
        }
      });
      await use();
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export type RoleName = 'owner' | 'estimator' | 'foreman' | 'employee' | 'accounting';

/** Phones keep the role picker in the demo sheet; desktop keeps it in the header. */
export const isPhone = (page: Page): boolean => page.viewportSize()!.width < 992;

/** For tests of the desktop job page and navigation; phones have their own screens in mobile.spec.ts. */
export const desktopOnly = (page: Page): void => test.skip(isPhone(page), 'desktop layout');

const ROLE_NAME: Record<RoleName, string> = {
  owner: 'Owner / Manager',
  estimator: 'Estimator',
  foreman: 'Foreman',
  employee: 'Field Employee',
  accounting: 'Accounting',
};

export async function asRole(page: Page, role: RoleName): Promise<void> {
  if (!isPhone(page)) {
    await page.getByLabel('Role').selectOption(role);
    return;
  }
  const scope = await settled(page);
  await scope.getByRole('button', { name: /^Change role/ }).click();
  await page.getByRole('button', { name: ROLE_NAME[role], exact: true }).click();
  // The next tap on the role button is lost while the picker is still closing.
  await expect(page.locator('ion-action-sheet')).toBeHidden();
}

export async function closeDemoControls(page: Page): Promise<void> {
  await button(page, 'Close').click();
  await expect(page.getByTestId('demo-panel')).toBeHidden();
}

export const button = (page: Page, name: string | RegExp): Locator =>
  page.getByRole('button', { name, exact: typeof name === 'string' });

/** Waits for a phone screen change to finish and returns the one screen left showing. */
export async function settled(page: Page, title?: string): Promise<Locator> {
  const showing = page.locator('ion-router-outlet > .ion-page:not(.ion-page-hidden)');
  // Naming the destination avoids passing before the change has even started.
  if (title) await expect(showing.getByTestId('app-title')).toHaveText([title]);
  await expect(showing).toHaveCount(1);
  await expect(showing).not.toHaveClass(/ion-page-invisible/);
  return showing;
}

export async function openDemoControls(page: Page): Promise<Locator> {
  // A phone keeps earlier screens in the page; only the one showing has the button to press.
  if (isPhone(page)) {
    const scope = await settled(page);
    await scope.getByRole('button', { name: /^Change role/ }).click();
    await page.getByRole('button', { name: 'Demo tools', exact: true }).click();
  } else {
    await page.getByRole('button', { name: 'Demo tools', exact: true }).click();
  }
  const panel = page.getByTestId('demo-panel');
  await expect(panel).toBeVisible();
  return panel;
}

export async function jumpTo(page: Page, stage: string): Promise<void> {
  const panel = await openDemoControls(page);
  await panel.getByLabel('Workflow stage').selectOption(stage);
  await button(page, 'Load stage').click();
  await button(page, 'Replace').click();
  await expect(panel).toBeHidden();
  if (!isPhone(page)) return;
  await expect(page).toHaveURL(/jobs\/job-2041$/);
  await settled(page);
}

/** Turns guided demo mode on for the job already loaded, as the presenter does with Resume guided demo. */
export async function resumeGuided(page: Page): Promise<void> {
  const panel = await openDemoControls(page);
  await panel.getByRole('button', { name: 'Resume guided demo' }).click();
  await expect(panel).toBeHidden();
  if (isPhone(page)) await settled(page);
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const roots = [document.documentElement];
    for (const content of document.querySelectorAll('ion-content')) {
      const scroller = content.shadowRoot?.querySelector('.inner-scroll');
      if (scroller) roots.push(scroller as HTMLElement);
    }
    return Math.max(...roots.map((el) => el.scrollWidth - el.clientWidth));
  });
  expect(overflow).toBeLessThanOrEqual(1);
}

/** The Foreman verifies every report waiting for review. */
export async function verifyAll(page: Page): Promise<void> {
  const scope = isPhone(page) ? await settled(page) : page;
  const verify = scope.getByRole('button', { name: /^Verify / });
  while ((await verify.count()) > 0) await verify.first().click();
}

/**
 * One employee finishes a short day: four hours on site, ten loads reported, nothing else assigned or verified.
 * Leaves the job on site with most of the work outstanding.
 */
export async function partialDay(page: Page, guided = false): Promise<void> {
  await page.goto('./app/dashboard');
  await jumpTo(page, 'in_progress');
  if (guided) await resumeGuided(page);
  await asRole(page, 'employee');
  const demo = isPhone(page) ? await openDemoControls(page) : page;
  await demo.getByRole('button', { name: 'Demo: +4 hours' }).click();
  if (isPhone(page)) await closeDemoControls(page);
  const at = isPhone(page) ? await settled(page) : page;
  await at.getByRole('button', { name: 'Clock out', exact: true }).click();
  if (isPhone(page)) await at.getByRole('button', { name: 'Report work', exact: true }).click();
  await page.getByLabel('Loads completed').fill('10');
  await button(page, 'Submit work report').click();
  if (isPhone(page)) await button(page, 'Done').click();
}
