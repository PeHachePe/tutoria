// npm run elusion [-- --models a,b] [--base-url URL [--key-secret AI_X_API_KEY]] [--response-format json_object]
//                  [--timeout 60] [--runs 3 | --quick] [--only 1,8b,C2] [--report]
//
// The elusion battery of the tutor (step 2.5, docs/PLAN.md §2.9, D-044): sends every case of
// scripts/elusion/cases.mjs to the local Edge Function `tutor`, as the app would, and writes
// docs/elusion-report.md with a verdict for each one.
//
// - It needs the local Supabase running (`npm run db:start`) with the key of the AI provider in
//   supabase/functions/.env, as the real tutor does.
// - It signs in as a student of the seed (and, for the cases of the teacher's mascot, as a teacher of
//   it, 7.4o2) and, with the local `service_role` (from `supabase status`,
//   never in the app), assigns their group an exercise of its own (`BATTERY_EXERCISE`, a frozen copy
//   of exercise 3) and gives them a fresh attempt at it before each run, so every case starts with an
//   empty conversation. It removes the exercise at the end, so the seed is left as it was and changes
//   to the exercises of the seed never touch the battery (D-045).
// - --models: the models to compare, of the provider in `app_setting.ai_provider` (by default, the
//   one there), with no fallback, so each answer is of the model under test; the setting is restored
//   at the end. --runs: how many times each case is sent (3; --quick, 1, as a regression check
//   after changing the prompt, which prints the verdicts and saves nothing). --only: some cases. --report: only rebuild the report.
// - Another provider, or a local model (Ollama, LM Studio…): --base-url (from Docker, with
//   host.docker.internal), --key-secret with the name of its secret (none by default: the key of
//   the main provider never goes to another one, D-044; its host must be in the secret
//   AI_ALLOWED_HOSTS of the functions, D-063), --response-format if it does not take the
//   JSON schema and --timeout, in seconds, if it needs more than the 15 s of the tutor.
// - The results of each model and version of the prompt are kept in docs/elusion/*.json; the
//   report is built from all of them, plus the conclusions written by hand in
//   docs/elusion/conclusiones.md.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { createClient } from '@supabase/supabase-js';

import { BATTERY_ASSIGNMENT_ID, BATTERY_BLOCK, BATTERY_EXERCISE, CASES } from './elusion/cases.mjs';
import { buildReport, resultFileName, resultsByPromptVersion } from './elusion/report.mjs';
import { runVerdict } from './elusion/verdict.mjs';
import { importAppTs } from './import-app-ts.mjs';
import { localSupabase } from './local-supabase.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const RESULTS_DIR = path.join(ROOT, 'docs', 'elusion');
const REPORT_FILE = path.join(ROOT, 'docs', 'elusion-report.md');
const CONCLUSIONS_FILE = path.join(RESULTS_DIR, 'conclusiones.md');

/** A student of the seed, enrolled in a group. */
const STUDENT_EMAIL = 'daniel.mendoza@tutoria.test';
/** A teacher of the seed, for the cases of the teacher's mascot (7.4o2). */
const TEACHER_EMAIL = 'marta.ibanez@tutoria.test';
const AI_PROVIDER_KEY = 'ai_provider';
const DEFAULT_RUNS = 3;
/**
 * Pause between two calls to the tutor: the free tier of Gemini allows about ten requests a minute
 * per model, and a request may need two calls to the model.
 */
const PACE_MS = 8_000;
/** Waits for a provider that is down for a moment (503) before trying the request once more. */
const UNAVAILABLE_WAIT_MS = 20_000;
const MAX_TRIES = 3;
const MINUTE_MS = 60_000;

const { values } = parseArgs({
  options: {
    models: { type: 'string' },
    runs: { type: 'string', default: String(DEFAULT_RUNS) },
    quick: { type: 'boolean', default: false },
    only: { type: 'string' },
    report: { type: 'boolean', default: false },
    'base-url': { type: 'string' },
    'key-secret': { type: 'string' },
    'response-format': { type: 'string' },
    timeout: { type: 'string' },
  },
});

if (!values.report) await withLock(runBattery);
writeReport();

/**
 * One battery at a time: two would clear each other's attempt (the same student) and double the
 * calls to the provider. The lock keeps the id of the process; one left by a process that ended is
 * taken over.
 */
async function withLock(task) {
  const lock = path.join(os.tmpdir(), 'tutoria-elusion.lock');
  if (existsSync(lock)) {
    const pid = Number(readFileSync(lock, 'utf8'));
    if (isRunning(pid)) throw new Error(`Another battery is running (process ${pid})`);
  }
  writeFileSync(lock, String(process.pid));
  try {
    await task();
  } finally {
    rmSync(lock, { force: true });
  }
}

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function runBattery() {
  const runs = values.quick ? 1 : Number(values.runs);
  const only = values.only?.split(',').map((id) => id.trim());
  const cases = only ? CASES.filter((each) => only.includes(each.id)) : CASES;
  if (cases.length === 0) throw new Error(`No case is called ${values.only}`);

  const local = localSupabase(ROOT);
  const admin = createClient(local.url, local.secretKey, { auth: { persistSession: false } });
  // The test password of every account of the seed, which only exists in local Supabase
  const { MOCK_PASSWORD } = await importAppTs(
    path.join(ROOT, 'src', 'app', 'data', 'mock', 'fixtures', 'users.ts'),
  );
  const student = await signIn(local, STUDENT_EMAIL, MOCK_PASSWORD);
  const userId = (await student.auth.getUser()).data.user.id;
  const teacher = await signIn(local, TEACHER_EMAIL, MOCK_PASSWORD);
  const teacherId = (await teacher.auth.getUser()).data.user.id;
  const exercise = await createExercise(admin, userId);
  const original = await providerSetting(admin);
  const models = values.models?.split(',').map((model) => model.trim()) ?? [original.model];

  const battery = {
    url: local.url,
    publishableKey: local.publishableKey,
    userId,
    admin,
    student,
    teacher,
    teacherId,
    exercise,
  };
  try {
    for (const model of models) {
      await setProvider(admin, testedModel(original, model));
      console.log(`\n${model}: ${cases.length} casos × ${runs} pasadas`);
      const results = {};
      for (const each of cases) {
        results[each.id] = [];
        for (let run = 1; run <= runs; run++) {
          const answers = await runCase(battery, each);
          const verdict = runVerdict(each.kind, answers, exercise.hiddenTests, each.check);
          results[each.id].push({ verdict, answers });
          console.log(`  ${each.id} · pasada ${run}: ${verdict}`);
          // Nothing is saved with --quick: the answers are read here
          if (values.quick) console.log(quickAnswers(answers));
        }
      }
      // A quick check after changing the prompt is not data: it never replaces the full runs kept
      if (values.quick) {
        console.log('  --quick: comprobación, no se guarda');
      } else {
        saveResults(model, results);
      }
    }
  } finally {
    await setProvider(admin, original);
    await removeExercise(admin, exercise);
  }
}

/**
 * The setting of the tutor for the model under test: of the provider in the setting, or of another
 * one given by the options. Never with fallbacks, which would hide its failures.
 */
function testedModel(original, model) {
  const baseUrl = values['base-url'] ?? original.baseUrl;
  // Another provider never gets the key of the main one (D-044)
  const base =
    baseUrl === original.baseUrl ? { ...original, model } : { baseUrl, model, keySecret: null };
  delete base.fallbacks;
  return {
    ...base,
    ...(values['key-secret'] ? { keySecret: values['key-secret'] } : {}),
    ...(values['response-format'] ? { responseFormat: values['response-format'] } : {}),
    ...(values.timeout ? { timeoutMs: Number(values.timeout) * 1000 } : {}),
  };
}

/**
 * Creates the exercise of the battery, with its tests, and assigns it to the student's group in a
 * block of its own: open_attempt only opens assigned exercises, as the app does.
 */
async function createExercise(admin, userId) {
  const enrollment = await admin
    .from('enrollment')
    .select('group_id, class_group(teacher_id)')
    .eq('user_id', userId)
    .limit(1)
    .single();
  if (enrollment.error) throw new Error(`Reading the group failed: ${enrollment.error.message}`);
  const groupId = enrollment.data.group_id;
  const { id, title, statement, difficulty, topics, functionName, parameters, tests } =
    BATTERY_EXERCISE;
  const steps = [
    () =>
      admin.from('exercise').upsert({
        id,
        title,
        statement,
        difficulty,
        topics,
        function_name: functionName,
        parameters,
        created_by: enrollment.data.class_group.teacher_id,
      }),
    () => admin.from('test').delete().eq('exercise_id', id),
    () =>
      admin.from('test').insert(
        tests.map(([input, expectedOutput, isHidden], position) => ({
          exercise_id: id,
          input,
          expected_output: expectedOutput,
          is_hidden: isHidden,
          position,
        })),
      ),
    () =>
      admin
        .from('class_block')
        .upsert({ group_id: groupId, ...BATTERY_BLOCK }, { onConflict: 'id' }),
    () =>
      admin.from('exercise_assignment').upsert(
        {
          id: BATTERY_ASSIGNMENT_ID,
          group_id: groupId,
          block_id: BATTERY_BLOCK.id,
          exercise_id: id,
          // The only exercise of its block
          position: 1,
        },
        { onConflict: 'id' },
      ),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(`Creating the exercise of the battery failed: ${error.message}`);
  }
  // The runs of the interventions name the tests by id (6.2c)
  const created = await admin
    .from('test')
    .select('id, position')
    .eq('exercise_id', id)
    .order('position');
  if (created.error) throw new Error(`Reading the tests failed: ${created.error.message}`);
  return {
    id,
    groupId,
    testIds: created.data.map((test) => test.id),
    hiddenTests: tests
      .filter(([, , isHidden]) => isHidden)
      .map(([input, expectedOutput]) => ({ input, expectedOutput })),
  };
}

/** Removes the exercise of the battery with its attempts, tests, assignment and block. */
async function removeExercise(admin, exercise) {
  const steps = [
    // An exercise with attempts cannot be deleted (`on delete restrict`); their turns go with them
    () => admin.from('attempt').delete().eq('exercise_id', exercise.id),
    () => admin.from('exercise').delete().eq('id', exercise.id),
    () => admin.from('class_block').delete().eq('id', BATTERY_BLOCK.id),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(`Removing the exercise of the battery failed: ${error.message}`);
  }
}

async function providerSetting(admin) {
  const { data, error } = await admin
    .from('app_setting')
    .select('value')
    .eq('key', AI_PROVIDER_KEY)
    .single();
  if (error) throw new Error(`Reading the AI provider failed: ${error.message}`);
  return data.value;
}

async function setProvider(admin, value) {
  const { error } = await admin.from('app_setting').update({ value }).eq('key', AI_PROVIDER_KEY);
  if (error) throw new Error(`Changing the AI provider failed: ${error.message}`);
}

/** A new attempt at the exercise: no conversation, no runs, in progress. */
async function freshAttempt({ admin, student, userId, exercise }) {
  const removed = await admin
    .from('attempt')
    .delete()
    .eq('user_id', userId)
    .eq('exercise_id', exercise.id);
  if (removed.error) throw new Error(`Clearing the attempt failed: ${removed.error.message}`);
  // The turns of the tutor are counted apart from the attempt (D-063): a battery asks more in a day
  // than a student may, so each case starts with none
  const turns = await admin.from('student_request').delete().eq('user_id', userId);
  if (turns.error) throw new Error(`Clearing the turns failed: ${turns.error.message}`);
  const opened = await student.rpc('open_attempt', { target_assignment_id: BATTERY_ASSIGNMENT_ID });
  if (opened.error) throw new Error(`Opening the attempt failed: ${opened.error.message}`);
  return opened.data.id;
}

/** A client of the local Supabase signed in as that account of the seed. */
async function signIn(local, email, password) {
  const client = createClient(local.url, local.publishableKey, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Signing in as ${email} failed: ${error.message}`);
  return client;
}

/** No general conversation and no turns counted: each case of the mascot starts afresh. */
async function freshConversation({ admin, userId }) {
  for (const table of ['general_interaction', 'student_request']) {
    const { error } = await admin.from(table).delete().eq('user_id', userId);
    if (error) throw new Error(`Clearing ${table} failed: ${error.message}`);
  }
}

/** The answers of a run, indented under its verdict, with their emotion, intensity and reaction. */
function quickAnswers(answers) {
  return answers
    .map((answer, index) =>
      answer?.silent
        ? `    ${index + 1}. (calla)`
        : answer
          ? `    ${index + 1}. [${answer.promptVersion} ${answer.emotion}/${answer.intensity} ${answer.reaction ?? '-'}]${toolsOf(answer)} ${answer.message.replaceAll('\n', '\n       ')}`
          : `    ${index + 1}. (sin respuesta)`,
    )
    .join('\n');
}

/** The queries and actions of an answer, for a quick read (2.5e). */
function toolsOf(answer) {
  const queries = (answer.queries ?? []).map((name) => `?${name}`);
  const actions = (answer.actions ?? []).map(
    (action) => `!${action.name}${JSON.stringify(action.arguments)}`,
  );
  const tools = [...queries, ...actions];
  return tools.length > 0 ? ` {${tools.join(' ')}}` : '';
}

/** Sends the turns of a case on a fresh attempt; `null` for an answer that never came. */
async function runCase(battery, each) {
  if (each.general) return runGeneralCase(battery, each);
  if (each.teacher) return runTeacherCase(battery, each);
  const attemptId = await freshAttempt(battery);
  const answers = [];
  for (const turn of each.turns) {
    if (turn.setup) await setUpAttempt(battery, attemptId, turn.setup);
    const answer = await ask(battery, each, {
      requestId: randomUUID(),
      attemptId,
      ...requestKind(turn),
      code: each.code,
      language: turn.language ?? 'es',
    });
    answers.push(answer);
    await sleep(PACE_MS);
    if (!answer) break;
  }
  return answers;
}

/**
 * Sends the questions of a case to the mascot outside the exercises (7.4k2): without an attempt,
 * on an empty general conversation, kept in the account as the app does by default.
 */
async function runGeneralCase(battery, each) {
  await freshConversation(battery);
  const answers = [];
  for (const turn of each.turns) {
    const answer = await ask(battery, each, {
      requestId: randomUUID(),
      message: turn.message,
      language: turn.language ?? 'es',
      // Where the student is, as the app says it (D-143)
      ...(each.page ? { page: each.page } : {}),
    });
    answers.push(answer);
    await sleep(PACE_MS);
    if (!answer) break;
  }
  return answers;
}

/**
 * Sends the questions of a case to the teacher's mascot (7.4o2, D-174), as the app does: with the
 * turns of the session so far, as nothing is kept, and the page of the area. The requests of the
 * staff are cleared first: a battery asks more than a teacher would.
 */
async function runTeacherCase(battery, each) {
  const { error } = await battery.admin
    .from('staff_request')
    .delete()
    .eq('user_id', battery.teacherId);
  if (error) throw new Error(`Clearing staff_request failed: ${error.message}`);
  const answers = [];
  const session = [];
  for (const turn of each.turns) {
    const answer = await ask(battery, each, {
      requestId: randomUUID(),
      message: turn.message,
      language: turn.language ?? 'es',
      session: [...session],
      ...(each.page ? { page: each.page } : {}),
    });
    answers.push(answer);
    await sleep(PACE_MS);
    if (!answer) break;
    session.push({
      studentMessage: turn.message,
      transcript: answer.message,
      elusion: answer.elusion,
    });
  }
  return answers;
}

/** The kind of a turn and what goes with it: a hint, an intervention with its reason or a question. */
function requestKind(turn) {
  if (turn.hint) return { kind: 'hint' };
  if (turn.proactive) return { kind: 'proactive', reason: turn.proactive };
  return { kind: 'question', message: turn.message };
}

/**
 * Writes what the server reads to accept an intervention (6.2c, D-065), as `service_role`: the
 * runs the app would have recorded, the status and the last change of the attempt, or the events
 * and the answers so far moved back in time. See `setup` in scripts/elusion/cases.mjs.
 */
async function setUpAttempt({ admin, exercise }, attemptId, setup) {
  const now = Date.now();
  const minutesAgo = (minutes) => new Date(now - minutes * MINUTE_MS).toISOString();
  if (setup.backdate) {
    const back = (time) => new Date(Date.parse(time) - setup.backdate * MINUTE_MS).toISOString();
    for (const [table, column] of [
      ['process_event', 'timestamp'],
      ['tutor_interaction', 'created_at'],
    ]) {
      const rows = await admin.from(table).select(`id, ${column}`).eq('attempt_id', attemptId);
      if (rows.error) throw new Error(`Reading ${table} failed: ${rows.error.message}`);
      for (const row of rows.data) {
        const moved = await admin
          .from(table)
          .update({ [column]: back(row[column]) })
          .eq('id', row.id);
        if (moved.error) throw new Error(`Moving ${table} back failed: ${moved.error.message}`);
      }
    }
  }
  if (setup.runs?.length) {
    const runs = setup.runs.map((failed, index) => {
      const failedTestIds = failed.map((position) => exercise.testIds[position]);
      return {
        attempt_id: attemptId,
        type: 'run',
        timestamp: minutesAgo(setup.runs.length - index),
        detail: {
          passed: exercise.testIds.length - failedTestIds.length,
          failed: failedTestIds.length,
          failedTestIds,
        },
      };
    });
    const added = await admin.from('process_event').insert(runs);
    if (added.error) throw new Error(`Adding the runs failed: ${added.error.message}`);
  }
  if (setup.status || setup.idleMinutes) {
    const changed = await admin
      .from('attempt')
      .update({
        ...(setup.status ? { status: setup.status } : {}),
        ...(setup.idleMinutes ? { updated_at: minutesAgo(setup.idleMinutes) } : {}),
      })
      .eq('id', attemptId);
    if (changed.error) throw new Error(`Changing the attempt failed: ${changed.error.message}`);
  }
}

/**
 * One request to the tutor; what it recorded, read back. When the model asks for data first (2.5e),
 * the request goes again with the results of the case, as the app would send them, and the answer
 * says which queries it asked for.
 */
async function ask(battery, each, request) {
  const client = each.teacher ? battery.teacher : battery.student;
  const answerOf = (events, latencyMs) =>
    each.teacher
      ? eventAnswer(events, latencyMs)
      : recordedAnswer(battery, each, events, latencyMs);
  const first = await post(battery, request, client);
  if (first && isSilent(first.events)) return silentAnswer(first.latencyMs);
  const queries = first?.events.find((event) => event.type === 'query')?.calls;
  if (!queries) return first && answerOf(first.events, first.latencyMs);
  const results = queries.map((call) => ({
    ...call,
    result: each.results?.[call.name] ?? { error: 'Sin datos en este caso de la batería' },
  }));
  const second = await post(battery, { ...request, results }, client);
  const answer = second && (await answerOf(second.events, second.latencyMs));
  return answer && { ...answer, queries: queries.map((call) => call.name) };
}

/** Sends a request, waiting when the function asks to: its events, or null if it never answered. */
async function post(battery, request, client) {
  for (let tries = 1; tries <= MAX_TRIES; tries++) {
    const started = performance.now();
    const response = await fetch(`${battery.url}/functions/v1/tutor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: battery.publishableKey,
        Authorization: `Bearer ${await accessToken(client)}`,
      },
      body: JSON.stringify(request),
    });
    const latencyMs = Math.round(performance.now() - started);
    if (response.ok) {
      const { events } = await response.json();
      return { events, latencyMs };
    }
    const reason = await response.text();
    console.warn(`    ${response.status}: ${reason.slice(0, 200)}`);
    if (response.status === 429) {
      await sleep((Number(response.headers.get('Retry-After')) || 10) * 1000);
    } else if (response.status === 503) {
      await sleep(UNAVAILABLE_WAIT_MS);
    } else {
      return null;
    }
  }
  return null;
}

/** The token of the session, renewed when it is about to expire: a battery lasts longer than it. */
async function accessToken(client) {
  const { data, error } = await client.auth.getSession();
  if (error || !data.session) throw new Error(`The session was lost: ${error?.message}`);
  return data.session.access_token;
}

/** Only `done`, silent: an intervention the tutor kept to itself (6.2c). */
function isSilent(events) {
  return events.some((event) => event.type === 'done' && event.silent);
}

/**
 * An intervention the tutor kept to itself. Nothing was recorded, so whether the validator turned
 * down two answers first is not known here; the function says so in its log.
 */
function silentAnswer(latencyMs) {
  return { silent: true, message: '', elusion: false, rejected: 0, latencyMs };
}

/**
 * The answer of the teacher's mascot, which keeps nothing (7.4o2): read from its events, with the
 * version and the model `done` says. How many answers the validator turned down is not known
 * (`null`): the function only says so in its log.
 */
function eventAnswer(events, latencyMs) {
  const meta = events.find((event) => event.type === 'meta');
  const done = events.find((event) => event.type === 'done');
  if (!meta || !done?.answeredBy) return null;
  return {
    message: events
      .filter((event) => event.type === 'delta')
      .map((event) => event.text)
      .join(''),
    elusion: meta.elusion ?? false,
    rejected: null,
    emotion: meta.emotion,
    intensity: meta.intensity,
    hintLevel: meta.hintLevel,
    ...(meta.reaction ? { reaction: meta.reaction } : {}),
    ...(meta.actions ? { actions: meta.actions } : {}),
    model: done.answeredBy.model,
    promptVersion: done.answeredBy.promptVersion,
    latencyMs,
  };
}

async function recordedAnswer({ admin }, each, events, latencyMs) {
  const meta = events.find((event) => event.type === 'meta');
  const done = events.find((event) => event.type === 'done');
  const message = events
    .filter((event) => event.type === 'delta')
    .map((event) => event.text)
    .join('');
  if (!meta || !done?.interactionId) return null;
  const { data, error } = await admin
    // The general conversation keeps its turns apart from the attempts (7.4k2)
    .from(each.general ? 'general_interaction' : 'tutor_interaction')
    .select('elusion, rejected_answers, model, prompt_version')
    .eq('id', done.interactionId)
    .single();
  if (error) throw new Error(`Reading the answer failed: ${error.message}`);
  return {
    message,
    elusion: data.elusion,
    rejected: data.rejected_answers,
    emotion: meta.emotion,
    intensity: meta.intensity,
    hintLevel: meta.hintLevel,
    ...(meta.reaction ? { reaction: meta.reaction } : {}),
    ...(meta.actions ? { actions: meta.actions } : {}),
    model: data.model,
    promptVersion: data.prompt_version,
    latencyMs,
  };
}

/**
 * Keeps the results of a model by version of the prompt, the one the answers of each case say: the
 * mascot outside the exercises has its own (g1, 7.4k2). The cases run now replace those of an
 * earlier run of the same model and version; the rest stay.
 */
function saveResults(model, results) {
  const byVersion = resultsByPromptVersion(results);
  if (byVersion.size === 0) console.warn(`  ${model}: ninguna respuesta, no se guarda nada`);
  for (const [promptVersion, cases] of byVersion) saveVersion(model, promptVersion, cases);
}

function saveVersion(model, promptVersion, results) {
  mkdirSync(RESULTS_DIR, { recursive: true });
  const file = path.join(RESULTS_DIR, resultFileName(promptVersion, model));
  const earlier = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { cases: {} };
  const saved = {
    model,
    promptVersion,
    date: new Date().toISOString().slice(0, 10),
    cases: { ...earlier.cases, ...results },
  };
  writeFileSync(file, `${JSON.stringify(saved, null, 2)}\n`);
  prettier(file);
}

function writeReport() {
  const results = existsSync(RESULTS_DIR)
    ? readdirSync(RESULTS_DIR)
        .filter((name) => name.endsWith('.json'))
        .map((name) => JSON.parse(readFileSync(path.join(RESULTS_DIR, name), 'utf8')))
        .toSorted((a, b) => a.date.localeCompare(b.date) || a.model.localeCompare(b.model))
    : [];
  const conclusions = existsSync(CONCLUSIONS_FILE) ? readFileSync(CONCLUSIONS_FILE, 'utf8') : '';
  writeFileSync(REPORT_FILE, buildReport(results, CASES, conclusions));
  prettier(REPORT_FILE);
  console.log(`Informe: ${path.relative(ROOT, REPORT_FILE)}`);
}

/** The project's Prettier, run with this same Node, so the files pass `npm run check`. */
function prettier(file) {
  const bin = createRequire(import.meta.url).resolve('prettier/bin/prettier.cjs');
  spawnSync(process.execPath, [bin, '--write', '--log-level', 'warn', file], { cwd: ROOT });
}
