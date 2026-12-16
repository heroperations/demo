import { defineConfig, devices } from '@playwright/test';

// PAGES=1 builds for the GitHub Pages base path and serves dist/ the way Pages does.
const pages = !!process.env.PAGES;
// E2E_PORT lets the tests run beside a dev server that is already open.
const port = process.env.E2E_PORT ?? '5173';
// LIVE_URL runs the same tests against an already deployed site (end it with a slash).
const live = process.env.LIVE_URL;
const baseURL = live ? live : pages ? 'http://localhost:4173/demo/' : `http://localhost:${port}/`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'Mobile Chrome', use: { ...devices['Pixel 7'] } },
    { name: 'Desktop Chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 850 } } },
    { name: 'Mobile Safari', use: { ...devices['iPhone 14'] } },
    { name: 'Desktop Safari', use: { ...devices['Desktop Safari'], viewport: { width: 1366, height: 850 } } },
  ],
  webServer: live
    ? undefined
    : {
        command: pages
          ? 'BASE_PATH=/demo/ npm run build && cp dist/index.html dist/404.html && node e2e/pages-server.mjs'
          : `npm run dev -- --port ${port} --strictPort${process.env.E2E_PORT ? ' --bypass-lock' : ''}`,
        url: baseURL,
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
