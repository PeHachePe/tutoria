// npm run seed [-- --check | --cloud [--demo-day YYYY-MM-DD]]
//
// Writes supabase/seed.sql from the same fixtures as the mock data (src/app/data/mock/fixtures),
// so both worlds share their data (4.3). With --check it only compares and fails if the file is
// out of date: `npm run check` uses it.
//
// With --cloud it writes the seed of the project in the cloud (steps 3.1 and 7.2d,
// docs/DESPLIEGUE.md) to tmp/cloud/, which git ignores: the same data with its dates moved whole
// weeks to the demo (today without --demo-day), a strong random password for each account it has to
// create, and accounts.csv with them, to keep in a password manager and delete. The same SQL loads
// the seed the first time and brings the project back to it before each demo (D-110).
//
// The TypeScript fixtures are imported directly (scripts/import-app-ts.mjs).
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { importAppTs } from './import-app-ts.mjs';
import { buildCloudSeedSql, createdAccountsQuery } from './seed/cloud.mjs';
import {
  DAY_MS,
  DAYS_PER_WEEK,
  demoShiftDays,
  schoolYearOf,
  SEED_TIME_ZONE,
  shiftSeed,
} from './seed/shift.mjs';
import { buildSeedSql } from './seed/sql.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const FIXTURES = path.join(ROOT, 'src', 'app', 'data', 'mock', 'fixtures');
const OUTPUT = path.join(ROOT, 'supabase', 'seed.sql');
const CLOUD_OUTPUT = path.join(ROOT, 'tmp', 'cloud');
/** 18 random bytes: 24 characters in base64url, far beyond what a guess or a dictionary reaches. */
const PASSWORD_BYTES = 18;

const { values } = parseArgs({
  options: {
    check: { type: 'boolean', default: false },
    cloud: { type: 'boolean', default: false },
    'demo-day': { type: 'string' },
  },
});
const { SEED, SEED_DAY } = await importAppTs(path.join(FIXTURES, 'seed.ts'));
// The same test password as the mock data: these accounts only exist in local Supabase.
const { MOCK_PASSWORD } = await importAppTs(path.join(FIXTURES, 'users.ts'));

if (values['demo-day'] && !values.cloud) {
  fail('--demo-day solo va con --cloud.');
}

if (values.cloud) {
  const accountsFile = path.join(CLOUD_OUTPUT, 'accounts.csv');
  if (existsSync(accountsFile)) {
    fail(
      `Ya existe ${path.relative(ROOT, accountsFile)}: guarda las contraseñas que te falten y bórralo antes de generar otro.`,
    );
  }
  const demoDay = values['demo-day'] ?? today();
  if (!isDay(demoDay)) {
    fail(`--demo-day ${demoDay}: tiene que ser un día, como 2026-12-03.`);
  }
  if (schoolYearOf(demoDay) !== schoolYearOf(SEED_DAY)) {
    fail(`La demo (${demoDay}) cae en otro curso que los datos del seed (${SEED_DAY}).`);
  }
  const days = demoShiftDays(SEED_DAY, demoDay);
  const seed = shiftSeed(SEED, days);
  const passwords = new Map(
    seed.users.map((user) => [user.id, randomBytes(PASSWORD_BYTES).toString('base64url')]),
  );
  // Only the accounts that can sign in: the disabled ones get a password nobody needs
  const csv = [
    'email,password,role,name',
    ...seed.users
      .filter(({ status }) => status !== 'disabled')
      .map(({ id, email, role, name }) => [email, passwords.get(id), role, `"${name}"`].join(',')),
  ];
  const batch = new Date().toISOString();
  mkdirSync(CLOUD_OUTPUT, { recursive: true });
  writeFileSync(
    path.join(CLOUD_OUTPUT, 'seed.sql'),
    buildCloudSeedSql(seed, (user) => passwords.get(user.id), batch),
  );
  writeFileSync(accountsFile, `${csv.join('\n')}\n`);
  const seedDay = shiftDay(SEED_DAY, days);
  console.log(
    `Fechas desplazadas ${days / DAYS_PER_WEEK} semanas: los datos quedan en el ${formatDay(seedDay)} y la demo es el ${formatDay(demoDay)}.`,
  );
  console.log(`Escritos seed.sql y accounts.csv en ${path.relative(ROOT, CLOUD_OUTPUT)}.`);
  console.log('\nCárgalo (borra lo creado en la nube y vuelve a la semilla):');
  console.log(`  npx supabase db query --remote -f ${path.join('tmp', 'cloud', 'seed.sql')}`);
  console.log('\nDespués, las cuentas que haya creado, las únicas de accounts.csv que valen:');
  console.log(`  npx supabase db query --remote --read-only "${createdAccountsQuery(batch)}"`);
  console.log('\nGuarda sus contraseñas en tu gestor y borra la carpeta.');
  process.exit(0);
}

const sql = buildSeedSql(SEED, MOCK_PASSWORD);

if (values.check) {
  const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8') : '';
  if (current !== sql) {
    console.error('supabase/seed.sql is out of date: run `npm run seed`.');
    process.exit(1);
  }
  console.log('supabase/seed.sql is up to date.');
} else {
  mkdirSync(path.dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, sql);
  console.log(`Wrote ${path.relative(ROOT, OUTPUT)} (${sql.split('\n').length} lines).`);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Today in the school, as `2026-12-03`. */
function today() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: SEED_TIME_ZONE });
}

function isDay(text) {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && new Date(text).toISOString().startsWith(text);
}

function shiftDay(day, days) {
  return new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** `miércoles 2/12/2026`. */
function formatDay(day) {
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(Date.parse(day))
    .replace(',', '');
}
