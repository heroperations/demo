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

export type RoleName = 'owner' | 'foreman' | 'employee' | 'accounting';

export async function asRole(page: Page, role: RoleName): Promise<void> {
  await page.getByLabel('Active role').selectOption(role);
}

export const button = (page: Page, name: string | RegExp): Locator =>
  page.getByRole('button', { name, exact: typeof name === 'string' });

export async function openDemoControls(page: Page): Promise<Locator> {
  await button(page, 'Demo controls').click();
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
