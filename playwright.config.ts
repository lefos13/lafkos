import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT) || 4321;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  /* A single worker keeps the first Vite dependency optimization deterministic
   * across desktop and mobile projects, while the browser matrix still runs. */
  workers: 1,
  fullyParallel: true,
  reporter: 'html',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  webServer: {
    command: `ASTRO_DEV_BACKGROUND=0 pnpm dev --host --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 5'] } },
  ],
});
