// npm run e2e:local [-- <playwright options>]
//
// The e2e tests against local Supabase (step 7.1a2, e2e/local/): the only ones that see the app and
// Supabase together (RLS, triggers, the Edge Functions and the real code runner). The same on macOS
// and Windows. Supabase must be running (`npm run db:start`).
//
// It starts from the seed every time: it runs `supabase db reset`, which ERASES what the local
// database holds (submissions, accounts created by hand…), so every run sees the same data: the tests
// sign in students who have not seen the notice on the data nor the welcome of the guided help.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
/** The Supabase CLI of devDependencies, as the npm scripts use it (CLAUDE.md). */
const SUPABASE = path.join(ROOT, 'node_modules', '.bin', 'supabase');
/** The API of local Supabase (environment.local.ts): `db reset` restarts Auth and cuts PostgREST. */
const API = 'http://127.0.0.1:55321';
const AUTH_HEALTH = `${API}/auth/v1/health`;
/** Any table: PostgREST answers 401 to the anonymous role once it has its schema, 503 before. */
const REST_PROBE = `${API}/rest/v1/app_user?select=id&limit=1`;
/** The publishable key of every local Supabase, read from where the app takes it. */
const PUBLISHABLE_KEY = readFileSync(
  path.join(ROOT, 'src', 'environments', 'environment.local.ts'),
  'utf8',
).match(/publishableKey: '([^']+)'/)?.[1];
const SERVICES_WAIT_MS = 60_000;
const SERVICES_POLL_MS = 500;
const SERVICE_UNAVAILABLE = 503;

/** Runs the Supabase CLI and returns whether it ended well; `quiet` hides its output. */
function supabase(args, { quiet = false } = {}) {
  const result = spawnSync(SUPABASE, args, {
    cwd: ROOT,
    stdio: quiet ? 'ignore' : 'inherit',
    // On Windows the CLI of node_modules/.bin is a .cmd, which only a shell runs
    shell: process.platform === 'win32',
  });
  return result.status === 0;
}

if (!supabase(['status'], { quiet: true })) {
  console.error('Supabase local no está arrancado: «npm run db:start» (con Docker abierto).');
  process.exit(1);
}

/** Waits until `answers` holds for a fresh response of `url`, or gives up after a minute. */
async function waitFor(url, answers, headers = {}) {
  const deadline = Date.now() + SERVICES_WAIT_MS;
  while (Date.now() < deadline) {
    try {
      if (answers(await fetch(url, { headers }))) return true;
    } catch {
      // Not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, SERVICES_POLL_MS));
  }
  return false;
}

/**
 * Waits until Auth answers again and PostgREST has its schema: `db reset` restarts Auth and cuts
 * the connection of PostgREST, which retries for up to 8 s and answers 503 meanwhile. With the
 * build in the cache the first test could sign in before (steps 7.1a2 and 7.1b1).
 */
async function waitForServices() {
  return (
    (await waitFor(AUTH_HEALTH, (response) => response.ok)) &&
    (await waitFor(REST_PROBE, (response) => response.status !== SERVICE_UNAVAILABLE, {
      apikey: PUBLISHABLE_KEY,
    }))
  );
}

console.log('Base de datos desde la semilla («supabase db reset»)…');
if (!supabase(['db', 'reset'])) process.exit(1);
if (!(await waitForServices())) {
  console.error('Auth o la API de Supabase local no responden tras «db reset».');
  process.exit(1);
}

const cli = path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js');
const child = spawn(
  process.execPath,
  [cli, 'test', '--project=local', ...process.argv.slice(2)],
  // E2E_TARGET tells playwright.config.ts to build and serve the `local` build instead of `demo`
  { cwd: ROOT, stdio: 'inherit', env: { ...process.env, E2E_TARGET: 'local' } },
);
child.on('exit', (code) => process.exit(code ?? 1));
