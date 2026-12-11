// npm run e2e:public [-- <playwright options>]
//
// The e2e tests of the public demo (7.4h3, e2e/public/): what only the `demo-public` build shows,
// the ribbon, the «DEMO» badge of the bar and the notice of the login. The same on macOS and
// Windows: npm scripts cannot set a variable the same way in both, so this script sets it.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const cli = path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js');
const child = spawn(
  process.execPath,
  [cli, 'test', '--project=public', ...process.argv.slice(2)],
  // E2E_TARGET tells playwright.config.ts to build and serve `demo-public` instead of `demo`
  { cwd: ROOT, stdio: 'inherit', env: { ...process.env, E2E_TARGET: 'demo-public' } },
);
child.on('exit', (code) => process.exit(code ?? 1));
