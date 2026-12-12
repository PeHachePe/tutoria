import { defineConfig, devices } from '@playwright/test';

/** Its own port, so the e2e tests never reuse a `npm start` or `npm run serve:demo` left open. */
const PORT = 4300;

/** The published app, for the smoke test of `npm run smoke` (step 3.1): no local server then. */
const SMOKE_URL = process.env['SMOKE_URL'];

/**
 * `npm run e2e:local` (scripts/e2e-local.mjs) sets it: the `local` project runs against local
 * Supabase, with the `local` build on a port of its own (step 7.1a2).
 */
const LOCAL = process.env['E2E_TARGET'] === 'local';
const LOCAL_PORT = 4301;

/**
 * `npm run e2e:public` (scripts/e2e-public.mjs) sets it: the `public` project runs against the
 * public demo (7.4h3), the build with its ribbon and the notice of the login, on a port of its own.
 */
const PUBLIC = process.env['E2E_TARGET'] === 'demo-public';
const PUBLIC_PORT = 4302;

/**
 * `npm run e2e:coverage` (scripts/e2e-coverage.mjs) sets it: the same `e2e` project against a build
 * with source maps, which that script has already made, to measure what code the tests run.
 */
const COVERAGE = process.env['E2E_TARGET'] === 'coverage';

/** The static server of a build: demo (simulated data), local (local Supabase) or demo-public. */
function serverOf(build: 'demo' | 'local' | 'demo-public', port: number) {
  return {
    // Built on every run (a few seconds with the cache), and never an already running server, so
    // the tests never see an old build
    command:
      build === 'demo'
        ? `npm run build:demo && npm run serve:demo -- ${port}`
        : `npm run ng -- build --configuration ${build} && npm run serve:demo -- ${port} ${build}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 180_000,
  };
}

/**
 * Waits twice as long on Windows (D-126): on the low-power Windows laptop the project is also
 * developed on, a page of the demo can take over 6 s to start, past the 5 s an `expect` waits by
 * default, though it shows right. On macOS and Linux the defaults of Playwright stay.
 */
const SLOW_MACHINE_FACTOR = process.platform === 'win32' ? 2 : 1;
const EXPECT_TIMEOUT_MS = 5_000 * SLOW_MACHINE_FACTOR;
const TEST_TIMEOUT_MS = 30_000 * SLOW_MACHINE_FACTOR;

/** The time zone of the school whatever the clock of the machine, as in the unit tests (D-074). */
const TEST_TIME_ZONE = 'Europe/Madrid';

/**
 * End-to-end tests, the screenshots of `npm run screenshots` (5.6) and the user manual of
 * `npm run manual` (7.0c) against the `demo` build:
 * optimized like production and with the simulated data, served as static files (step 1.1e, D-025).
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: TEST_TIMEOUT_MS,
  expect: { timeout: EXPECT_TIMEOUT_MS },
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: SMOKE_URL ?? `http://localhost:${LOCAL ? LOCAL_PORT : PUBLIC ? PUBLIC_PORT : PORT}`,
    locale: 'es-ES',
    timezoneId: TEST_TIME_ZONE,
    // Without animations: a click on a Material panel that is still opening (a mat-select scrolling
    // to its selected option) could land on another option. Material honours this preference.
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'e2e',
      testIgnore: ['screenshots/**', 'smoke/**', 'manual/**', 'local/**', 'public/**'],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'screenshots',
      testMatch: 'screenshots/capture.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // The user manual of `npm run manual` (7.0c): each guided task done from beginning to end
      name: 'manual',
      testMatch: 'manual/manual.spec.ts',
      // The whole Chromium in its new headless mode, as a real browser: the headless shell crashes
      // when the voice of the tutor is turned on
      // Without traces: each task opens its own context, and the manual keeps its own screenshot of
      // a failure in tmp/manual
      use: { ...devices['Desktop Chrome'], channel: 'chromium', trace: 'off' },
    },
    {
      // Against local Supabase, only through `npm run e2e:local`, which resets the database first.
      // Each test signs in a student of its own, so the tests never share data while in parallel.
      name: 'local',
      testMatch: 'local/**/*.spec.ts',
      // The real code runner and the `local` build, not optimized: more room to wait
      expect: { timeout: 10_000 },
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Against the public demo (7.4h3), only through `npm run e2e:public`: what only that build
      // shows, as the rest is the same simulated app as `demo`
      name: 'public',
      testMatch: 'public/**/*.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'smoke',
      testMatch: 'smoke/**',
      // The free cloud starts cold and is farther than the local demo: more room to wait
      expect: { timeout: 30_000 },
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: SMOKE_URL
    ? undefined
    : LOCAL
      ? serverOf('local', LOCAL_PORT)
      : PUBLIC
        ? serverOf('demo-public', PUBLIC_PORT)
        : COVERAGE
          ? { ...serverOf('demo', PORT), command: `npm run serve:demo -- ${PORT} e2e-coverage` }
          : serverOf('demo', PORT),
});
