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
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
/** The Supabase CLI of devDependencies, as the npm scripts use it (CLAUDE.md). */
const SUPABASE = path.join(ROOT, 'node_modules', '.bin', 'supabase');
/** Auth of local Supabase (environment.local.ts), which `db reset` restarts. */
const AUTH_HEALTH = 'http://127.0.0.1:55321/auth/v1/health';
const AUTH_WAIT_MS = 60_000;
const AUTH_POLL_MS = 500;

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

/**
 * Waits until Auth answers again: `db reset` restarts it, and with the build in the cache the first
 * test could sign in before it is back (step 7.1a2).
 */
async function waitForAuth() {
  const deadline = Date.now() + AUTH_WAIT_MS;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(AUTH_HEALTH)).ok) return true;
    } catch {
      // Not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, AUTH_POLL_MS));
  }
  return false;
}

console.log('Base de datos desde la semilla («supabase db reset»)…');
if (!supabase(['db', 'reset'])) process.exit(1);
if (!(await waitForAuth())) {
  console.error('Auth de Supabase local no responde tras «db reset».');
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
