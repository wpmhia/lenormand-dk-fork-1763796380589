import { defineConfig, devices } from "@playwright/test";

// Keep the deterministic E2E server off the DEV preview port and give it an isolated
// Next.js dist directory. E2E runs intentionally set the question-understanding kill
// switch for cost-free mocks; they must never bind port 4000 or overwrite DEV's .next.
const E2E_PORT = Number(process.env.PLAYWRIGHT_PORT ?? 4100);
const E2E_BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${E2E_PORT}`;
const E2E_DIST_DIR = process.env.PLAYWRIGHT_DIST_DIR ?? ".next-e2e";

/**
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Routine feedback is bounded; retry at most once in CI and never locally. */
  timeout: 30_000,
  globalTimeout: process.env.CI ? undefined : 4 * 60 * 1000,
  retries: process.env.CI ? 1 : 0,
  expect: { timeout: 5_000 },
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  /* Concise local output; CI annotations identify failing tests without serving a report. */
  reporter: process.env.CI ? "github" : "list",
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL: E2E_BASE_URL,

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: "on-first-retry",
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },

    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
    },

    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
    },

    /* Test against mobile viewports. */
    {
      name: "Mobile Chrome",
      use: { ...devices["Pixel 5"] },
    },
    {
      name: "Mobile Safari",
      use: { ...devices["iPhone 12"] },
    },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /* Run your local dev server before starting the tests */
  webServer: {
    command: `bun run dev -- --port ${E2E_PORT}`,
    url: E2E_BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    // Keep E2E deterministic, cost-free and isolated from production and DEV state:
    // disable external question understanding unless E2E_LIVE_AI=1, never write to the
    // production Redis counter/rate-limit data, and isolate the build cache/port.
    env: {
      ...process.env,
      NEXT_DIST_DIR: E2E_DIST_DIR,
      QUESTION_UNDERSTANDING_KILL_SWITCH: process.env.E2E_LIVE_AI === "1" ? "false" : "true",
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
    },
  },
});
