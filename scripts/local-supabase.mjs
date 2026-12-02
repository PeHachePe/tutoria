// The local Supabase, for the scripts that work against it (the elusion battery, the translation
// check): its addresses and keys, the same in every installation.
import { spawnSync } from 'node:child_process';

/** The URL and keys of the local Supabase; throws if it is not running. */
export function localSupabase(root) {
  // A fixed command in a shell, because the binary of node_modules/.bin is a .cmd on Windows
  const status = spawnSync('supabase status -o json', { cwd: root, encoding: 'utf8', shell: true });
  const json = status.stdout?.slice(status.stdout.indexOf('{'));
  if (status.status !== 0 || !json) {
    throw new Error('The local Supabase is not running: npm run db:start');
  }
  const { API_URL, PUBLISHABLE_KEY, ANON_KEY, SECRET_KEY, SERVICE_ROLE_KEY } = JSON.parse(json);
  return {
    url: API_URL,
    publishableKey: PUBLISHABLE_KEY ?? ANON_KEY,
    secretKey: SECRET_KEY ?? SERVICE_ROLE_KEY,
  };
}
