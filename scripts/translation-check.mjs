// npm run translation-check [-- --limit 10]
//
// How often the model keeps the code of an exercise when it translates it (step 7.4f, D-059): sends
// every exercise of the local Supabase, from its language to the other two, to the local Edge
// Function `translate`, as «Traducir con IA» would, and counts the translations that `keepsCode()`
// turned down. The function asks the model again (up to three times) and only says so in its log,
// so the tries of each translation are read from the log of the Edge Runtime, one at a time.
//
// - It needs the local Supabase running (`npm run db:start`), the key of the AI provider in
//   supabase/functions/.env and Docker, whose log it reads.
// - It signs in as a teacher of the seed and waits between translations, as the function allows
//   five a minute (TRANSLATIONS_PER_MINUTE). Nothing is saved in the database.
// - The results go to docs/elusion/translations/, one file per day and model.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { createClient } from '@supabase/supabase-js';

import { BATTERY_EXERCISE } from './elusion/cases.mjs';
import { importAppTs } from './import-app-ts.mjs';
import { localSupabase } from './local-supabase.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const RESULTS_DIR = path.join(ROOT, 'docs', 'elusion', 'translations');
const LOCALES = ['es', 'en', 'ca'];
/** A teacher of the seed, with classes, who may translate. */
const TEACHER_EMAIL = 'marta.ibanez@tutoria.test';
/** Five translations a minute per teacher (TRANSLATIONS_PER_MINUTE), with a margin. */
const PACE_MS = 13_000;
/** The line the function logs when a translation did not hold (supabase/functions/translate). */
const NOT_HELD = /The translation of \S+ did not hold: (\w+)/g;

const { values } = parseArgs({ options: { limit: { type: 'string' } } });

const local = localSupabase(ROOT);
const admin = createClient(local.url, local.secretKey, { auth: { persistSession: false } });
const teacher = createClient(local.url, local.publishableKey, { auth: { persistSession: false } });
const { MOCK_PASSWORD } = await importAppTs(
  path.join(ROOT, 'src', 'app', 'data', 'mock', 'fixtures', 'users.ts'),
);
const session = await teacher.auth.signInWithPassword({
  email: TEACHER_EMAIL,
  password: MOCK_PASSWORD,
});
if (session.error) throw new Error(`Signing in failed: ${session.error.message}`);

const exercises = await seedExercises();
const model = await providerModel();
const runtime = edgeRuntime();
console.log(`${model}: ${exercises.length} ejercicios, ${exercises.length * 2} traducciones`);

const translations = [];
for (const exercise of exercises) {
  for (const to of LOCALES.filter((locale) => locale !== exercise.sourceLocale)) {
    const result = await translate(exercise, to);
    translations.push(result);
    console.log(
      `  ${exercise.title} (${exercise.sourceLocale} → ${to}): ${result.status}, ${result.tries} ${result.tries === 1 ? 'intento' : 'intentos'}${result.problems.length ? ` (${result.problems.join(', ')})` : ''}`,
    );
    await sleep(PACE_MS);
  }
}

const summary = summarize(translations);
console.log(
  `\nA la primera: ${summary.firstTry} de ${summary.total}. Con reintento: ${summary.retried}. Sin traducción: ${summary.failed}.`,
);
console.log(`Problemas: ${JSON.stringify(summary.problems)}`);
save({ model, date: new Date().toISOString().slice(0, 10), summary, translations });

/** The exercises of the database, with what the form of a teacher sends to translate them. */
async function seedExercises() {
  const { data, error } = await admin
    .from('exercise')
    .select('id, title, statement, topics, source_locale, function_name, parameters')
    // The exercise of the elusion battery, if one is running, is not of the seed
    .neq('id', BATTERY_EXERCISE.id)
    .order('title');
  if (error) throw new Error(`Reading the exercises failed: ${error.message}`);
  const all = data.map((row) => ({
    id: row.id,
    title: row.title,
    statement: row.statement,
    topics: row.topics,
    sourceLocale: row.source_locale,
    functionName: row.function_name,
    parameters: row.parameters,
  }));
  return values.limit ? all.slice(0, Number(values.limit)) : all;
}

async function providerModel() {
  const { data, error } = await admin
    .from('app_setting')
    .select('value')
    .eq('key', 'ai_provider')
    .single();
  if (error) throw new Error(`Reading the AI provider failed: ${error.message}`);
  return data.value.model;
}

/** One translation, as the form asks for it, with the tries and problems of the log. */
async function translate(exercise, to) {
  const since = new Date().toISOString();
  const started = performance.now();
  const response = await fetch(`${local.url}/functions/v1/translate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: local.publishableKey,
      Authorization: `Bearer ${(await teacher.auth.getSession()).data.session.access_token}`,
    },
    body: JSON.stringify({
      from: exercise.sourceLocale,
      to,
      texts: { title: exercise.title, statement: exercise.statement, topics: exercise.topics },
      functionName: exercise.functionName,
      parameters: exercise.parameters,
    }),
  });
  const latencyMs = Math.round(performance.now() - started);
  const body = await response.json().catch(() => null);
  // The log may come a moment after the answer
  await sleep(500);
  const problems = [...runtimeLog(since).matchAll(NOT_HELD)].map((match) => match[1]);
  return {
    exerciseId: exercise.id,
    title: exercise.title,
    from: exercise.sourceLocale,
    to,
    status: response.status,
    tries: response.ok ? problems.length + 1 : problems.length,
    problems,
    latencyMs,
    ...(response.ok ? { translated: body } : { error: body?.error ?? null }),
  };
}

function summarize(results) {
  const ok = results.filter((result) => result.status === 200);
  const problems = {};
  for (const problem of results.flatMap((result) => result.problems)) {
    problems[problem] = (problems[problem] ?? 0) + 1;
  }
  return {
    total: results.length,
    firstTry: ok.filter((result) => result.tries === 1).length,
    retried: ok.filter((result) => result.tries > 1).length,
    failed: results.length - ok.length,
    problems,
  };
}

function save(result) {
  mkdirSync(RESULTS_DIR, { recursive: true });
  const file = path.join(
    RESULTS_DIR,
    `${result.date}--${result.model.replace(/[^\w.-]+/g, '-')}.json`,
  );
  writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
  const bin = createRequire(import.meta.url).resolve('prettier/bin/prettier.cjs');
  spawnSync(process.execPath, [bin, '--write', '--log-level', 'warn', file], { cwd: ROOT });
  console.log(`Resultados: ${path.relative(ROOT, file)}`);
}

/** The container of the Edge Runtime of the local Supabase, whose log has the tries. */
function edgeRuntime() {
  const listed = spawnSync(
    'docker',
    ['ps', '--filter', 'name=supabase_edge_runtime', '--format', '{{.Names}}'],
    { encoding: 'utf8' },
  );
  const name = listed.stdout?.trim().split('\n')[0];
  if (listed.status !== 0 || !name) throw new Error('The Edge Runtime is not running: db:start');
  return name;
}

function runtimeLog(since) {
  const log = spawnSync('docker', ['logs', '--since', since, runtime], { encoding: 'utf8' });
  return `${log.stdout}${log.stderr}`;
}
