// npm run db:types
//
// The types of the local database for the Supabase services (src/app/data/supabase/), formatted as
// the rest of the code. The same on macOS and Windows (step 7.4e): with a `>` in the npm script,
// cmd left the file empty, so here Node reads the output of the CLI and writes the file itself.
// Supabase must be running (`npm run db:start`).
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import * as prettier from 'prettier';

const ROOT = path.resolve(import.meta.dirname, '..');
/** The Supabase CLI of devDependencies, as the npm scripts use it (CLAUDE.md). */
const SUPABASE = path.join(ROOT, 'node_modules', '.bin', 'supabase');
const TARGET = path.join(ROOT, 'src', 'app', 'data', 'supabase', 'database.types.ts');
/** The types of a large schema are larger than the 1 MB that spawnSync keeps by default. */
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

const result = spawnSync(SUPABASE, ['gen', 'types', 'typescript', '--local'], {
  cwd: ROOT,
  encoding: 'utf8',
  maxBuffer: MAX_OUTPUT_BYTES,
  // On Windows the CLI of node_modules/.bin is a .cmd, which only a shell runs
  shell: process.platform === 'win32',
});
const types = result.stdout ?? '';
if (result.status !== 0 || !types.trim()) {
  // Nothing is written: an empty file would break the build of the Supabase services
  process.stderr.write(result.stderr ?? '');
  console.error('No se generaron los tipos: ¿está arrancado Supabase local («npm run db:start»)?');
  process.exit(1);
}

const options = await prettier.resolveConfig(TARGET);
writeFileSync(TARGET, await prettier.format(types, { ...options, filepath: TARGET }));
console.log(`Tipos de la base de datos en ${path.relative(ROOT, TARGET)}`);
