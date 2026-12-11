import { assertEquals, assertStringIncludes } from '@std/assert';

import type { ModelEndpoint, ProviderSetting } from '../_shared/provider-setting.ts';
import type { StaffRequestKind, StaffRequests } from '../_shared/staff-requests.ts';
import type { StudentRequestKind, StudentRequests } from '../_shared/student-requests.ts';
import type { CodeSandbox } from '../_shared/code-sandbox.ts';
import { type ChatMessage, type LlmProvider, ProviderError } from '../_shared/llm-provider.ts';
import { elusionReaction, type ToolRequest } from '../../../src/app/data/tutor/tutor-contract.ts';
import type {
  AnswerStore,
  GeneralAccount,
  GeneralStore,
  NewGeneralAnswer,
} from './answer-store.ts';
import { GENERAL_PROMPT_VERSION } from './general-prompt.ts';
import { TEACHER_DEFAULT_ANSWERS } from './teacher.ts';
import { TEACHER_PROMPT_VERSION } from './teacher-prompt.ts';
import {
  createTutorHandler,
  TUTOR_CALLS_PER_DAY,
  TUTOR_CALLS_PER_MINUTE,
  TUTOR_PREVIEWS_PER_DAY,
  TUTOR_PREVIEWS_PER_MINUTE,
} from './tutor.ts';

// The teacher's mascot in the function `tutor` (7.4o2, D-174, D-175): the account decides the
// conversation, never the request, and nothing of one role reaches the other

const REQUEST_ID = 'b0000000-0000-4000-8000-000000000002';
const FLASH: ModelEndpoint = {
  baseUrl: 'https://llm.test/v1',
  model: 'flash',
  keySecret: 'AI_API_KEY',
  responseFormat: 'json_schema',
};

/** An answer of the model, with what the test adds. */
function answer(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    message: 'Alumno 3 lleva 12 min sin avanzar.',
    emotion: 'encouragement',
    intensity: 2,
    reaction: 'eyes',
    elusion: false,
    ...extra,
  });
}

/** The tokens of the accounts: Lucía is a student, Marta a teacher, Ada of the administration. */
const USERS: Record<string, string> = {
  'token-lucia': 'lucia',
  'token-marta': 'marta',
  'token-ada': 'ada',
};

/** What the conversations share with the tutor of the exercise, which these tests never reach. */
class Store implements AnswerStore {
  readonly waiting = new Map<string, readonly ToolRequest[]>();
  setting: ProviderSetting | null = { models: [FLASH] };
  /** An exam in a group of the student, which never switches off the teacher's mascot. */
  exam = false;

  userOf(token: string) {
    return Promise.resolve(USERS[token] ?? null);
  }
  inExamMode() {
    return Promise.resolve(this.exam);
  }
  findAttempt() {
    return Promise.reject(new Error('Not an attempt'));
  }
  findActivity() {
    return Promise.reject(new Error('Not an attempt'));
  }
  findAnswer() {
    return Promise.reject(new Error('Not an attempt'));
  }
  keepQueries(requestId: string, userId: string, queries: readonly ToolRequest[]) {
    this.waiting.set(`${requestId} ${userId}`, queries);
    return Promise.resolve();
  }
  takeQueries(requestId: string, userId: string) {
    const queries = this.waiting.get(`${requestId} ${userId}`) ?? null;
    this.waiting.delete(`${requestId} ${userId}`);
    return Promise.resolve(queries);
  }
  providerSetting() {
    return Promise.resolve(this.setting);
  }
  recordAnswer() {
    return Promise.reject(new Error('Not an attempt'));
  }
}

/** The accounts and the student's conversation kept, which the teacher's never reads or writes. */
class General implements GeneralStore {
  readonly accounts: Record<string, GeneralAccount> = {
    lucia: { role: 'student', active: true },
    marta: { role: 'teacher', active: true },
    ada: { role: 'admin', active: true },
  };
  /** Every read or write of `general_interaction`, by whom. */
  readonly touched: string[] = [];
  readonly recorded: NewGeneralAnswer[] = [];

  accountOf(userId: string) {
    return Promise.resolve(this.accounts[userId] ?? null);
  }
  recentTurns(userId: string) {
    this.touched.push(`recentTurns ${userId}`);
    return Promise.resolve([]);
  }
  findGeneralAnswer(requestId: string) {
    this.touched.push(`findGeneralAnswer ${requestId}`);
    return Promise.resolve(null);
  }
  recordGeneralAnswer(recorded: NewGeneralAnswer) {
    this.touched.push(`recordGeneralAnswer ${recorded.userId}`);
    this.recorded.push(recorded);
    return Promise.resolve({ status: 'recorded' as const, interactionId: 'g-new' });
  }
}

class Students implements StudentRequests {
  wait = 0;
  readonly claims: [string, StudentRequestKind, number, number | undefined][] = [];
  claim(userId: string, kind: StudentRequestKind, perMinute: number, perDay?: number) {
    this.claims.push([userId, kind, perMinute, perDay]);
    return Promise.resolve(this.wait);
  }
}

/** The counter of the staff: `claim_staff_request` takes teachers and the administration. */
class Staff implements StaffRequests {
  wait = 0;
  readonly claims: [string, StaffRequestKind, number, number | undefined][] = [];
  claim(userId: string, kind: StaffRequestKind, perMinute: number, perDay?: number) {
    this.claims.push([userId, kind, perMinute, perDay]);
    return Promise.resolve(userId === 'lucia' ? null : this.wait);
  }
}

const NO_SANDBOX: CodeSandbox = { run: () => Promise.reject(new Error('No code to run')) };

class Provider implements LlmProvider {
  readonly model = 'flash';
  readonly requests: ChatMessage[][] = [];
  readonly formats: unknown[] = [];
  constructor(private readonly answers: (string | Error)[]) {}
  complete(messages: readonly ChatMessage[], format: unknown) {
    this.requests.push([...messages]);
    this.formats.push(format);
    const next = this.answers.shift() ?? answer();
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  }
}

function setup(answers: (string | Error)[] = []) {
  const store = new Store();
  const general = new General();
  const students = new Students();
  const staff = new Staff();
  const llm = new Provider(answers);
  const handle = createTutorHandler({
    store,
    general,
    students,
    staff,
    providerFor: () => llm,
    sandbox: NO_SANDBOX,
  });
  return { store, general, students, staff, llm, handle };
}

/** A question of the teacher, as the app sends it: always with the turns of the tab. */
function post(body: Record<string, unknown> = {}, token = 'token-marta'): Request {
  return new Request('http://functions.test/tutor', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      requestId: REQUEST_ID,
      message: '¿Quién necesita ayuda ahora?',
      language: 'es',
      session: [],
      ...body,
    }),
  });
}

/** The events of a response. */
async function events(response: Response): Promise<Record<string, unknown>[]> {
  return ((await response.json()) as { events: Record<string, unknown>[] }).events;
}

/** The names of the tools of a kind the provider was asked to follow. */
function formatTools(format: unknown, kind: 'query' | 'actions'): string[] {
  const { schema } = format as {
    schema: { properties: Record<string, { properties: Record<string, unknown> }> };
  };
  return Object.keys(schema.properties[kind].properties);
}

const STUCK = { name: 'getStuckStudents', arguments: {}, result: { stuck: [] } };

Deno.test('a teacher gets the answer of t1, counted with the staff and kept nowhere', async () => {
  const { handle, general, students, staff, llm } = setup();

  const response = await handle(post({ page: 'live', channel: 'typed' }));

  assertEquals(response.status, 200);
  assertEquals(await events(response), [
    {
      type: 'meta',
      emotion: 'encouragement',
      intensity: 2,
      hintLevel: 1,
      reaction: 'eyes',
      elusion: false,
    },
    { type: 'delta', text: 'Alumno 3 lleva 12 min sin avanzar.' },
    {
      type: 'done',
      interactionId: null,
      silent: false,
      answeredBy: { promptVersion: TEACHER_PROMPT_VERSION, model: 'flash' },
    },
  ]);
  // The counter of the staff, shared with trying an exercise; never the students'
  assertEquals(staff.claims, [
    ['marta', 'tutor', TUTOR_PREVIEWS_PER_MINUTE, TUTOR_PREVIEWS_PER_DAY],
  ]);
  assertEquals(students.claims, []);
  // Nothing of the student's conversation is read or written
  assertEquals(general.touched, []);
  const [[system, question]] = llm.requests;
  assertStringIncludes(system.content, 'acompañas a un docente');
  assertStringIncludes(question.content, '<mensaje_docente>');
  assertEquals(formatTools(llm.formats[0], 'query'), [
    'getTeacherGroups',
    'getStuckStudents',
    'getBlockProgress',
    'getStudentSummary',
  ]);
  assertEquals(formatTools(llm.formats[0], 'actions'), ['openTeacherPage']);
});

Deno.test('the account decides, never the request: the same body, each its own', async () => {
  const { handle, students, staff, llm } = setup();

  const asStudent = await handle(post({}, 'token-lucia'));
  const asTeacher = await handle(post());

  assertEquals((await events(asStudent)).at(-1)?.['answeredBy'], {
    promptVersion: GENERAL_PROMPT_VERSION,
    model: 'flash',
  });
  assertEquals((await events(asTeacher)).at(-1)?.['answeredBy'], {
    promptVersion: TEACHER_PROMPT_VERSION,
    model: 'flash',
  });
  assertEquals(students.claims, [['lucia', 'tutor', TUTOR_CALLS_PER_MINUTE, TUTOR_CALLS_PER_DAY]]);
  assertEquals(
    staff.claims.map(([userId]) => userId),
    ['marta'],
  );
  const [student, teacher] = llm.requests.map(([system]) => system.content);
  assertStringIncludes(student, 'Acompañas al alumno');
  assertEquals(student.includes('getStuckStudents'), false);
  assertStringIncludes(teacher, 'acompañas a un docente');
  assertEquals(teacher.includes('getMyProgress'), false);
});

Deno.test('a student who asks for the teacher’s conversation gets a 403', async () => {
  const { handle, students, staff, llm } = setup();
  // A page of the teacher, or the data of one of their tools
  for (const body of [{ page: 'live' }, { results: [STUCK] }]) {
    const response = await handle(post(body, 'token-lucia'));
    assertEquals(response.status, 403);
    assertStringIncludes(await response.text(), 'not a student’s');
  }
  assertEquals(students.claims, []);
  assertEquals(staff.claims, []);
  assertEquals(llm.requests.length, 0);
});

Deno.test('a teacher who asks for the student’s conversation gets a 403', async () => {
  const { handle, general, staff, llm } = setup();
  const progress = { name: 'getMyProgress', arguments: {}, result: { total: {} } };
  // The conversation kept in the account (no turns of the tab), a page or the data of the student
  for (const body of [{ session: undefined }, { page: 'catalog' }, { results: [progress] }]) {
    const response = await handle(post(body));
    assertEquals(response.status, 403);
    assertStringIncludes(await response.text(), 'not a teacher’s');
  }
  assertEquals(general.touched, []);
  assertEquals(staff.claims, []);
  assertEquals(llm.requests.length, 0);
});

Deno.test('what is not of either is a bad request, before anything is counted', async () => {
  const { handle, staff, llm } = setup();
  for (const body of [{ code: 'x' }, { message: '' }, { page: 'admin' }, { role: 'teacher' }]) {
    assertEquals((await handle(post(body))).status, 400, JSON.stringify(body));
  }
  assertEquals(staff.claims, []);
  assertEquals(llm.requests.length, 0);
});

Deno.test('the student’s tools are dropped in the teacher’s answer', async () => {
  const { handle } = setup([
    answer({
      query: { getMyProgress: {} },
      actions: {
        navigate: { to: 'catalog' },
        updateSettings: { theme: 'dark' },
        proposeFix: { line: 1, code: 'x' },
        insertSkeleton: { parameters: ['a'] },
        openTeacherPage: { to: 'history', group: 'DAW A' },
      },
    }),
  ]);
  const [meta] = await events(await handle(post({ page: 'live' })));
  assertEquals(meta['actions'], [
    { name: 'openTeacherPage', arguments: { to: 'history', group: 'DAW A' } },
  ]);
});

Deno.test('the teacher’s tools are dropped in the student’s answer', async () => {
  const { handle, store } = setup([
    answer({
      query: { getStuckStudents: {} },
      actions: {
        openTeacherPage: { to: 'live' },
        assignExercise: { exercise: 'Suma', block: 'Tema 1' },
        navigate: { to: 'data' },
      },
    }),
  ]);
  const [meta] = await events(await handle(post({}, 'token-lucia')));
  assertEquals(meta['actions'], [{ name: 'navigate', arguments: { to: 'data' } }]);
  assertEquals(store.waiting.size, 0);
});

Deno.test('assigning is only offered in Bloques, and dropped anywhere else', async () => {
  const assign = { assignExercise: { exercise: 'Suma', block: 'Tema 1' } };
  const { handle, llm } = setup([answer({ actions: assign }), answer({ actions: assign })]);

  const [inBlocks] = await events(await handle(post({ page: 'blocks' })));
  const [inLive] = await events(await handle(post({ page: 'live' })));

  assertEquals(inBlocks['actions'], [
    { name: 'assignExercise', arguments: { exercise: 'Suma', block: 'Tema 1' } },
  ]);
  assertEquals(inLive['actions'], undefined);
  assertEquals(formatTools(llm.formats[0], 'actions'), ['openTeacherPage', 'assignExercise']);
  assertEquals(formatTools(llm.formats[1], 'actions'), ['openTeacherPage']);
  assertStringIncludes(llm.requests[0][0].content, '- assignExercise(');
  assertEquals(llm.requests[1][0].content.includes('- assignExercise('), false);
});

Deno.test('the data of a query come back with the arguments as the model asked', async () => {
  const summary = { getStudentSummary: { student: 'Alumno 3' } };
  const asks = answer({ message: '', query: summary });
  const { handle, store, staff, llm } = setup([asks, asks]);

  const asked = await handle(post());
  assertEquals(await events(asked), [
    {
      type: 'query',
      calls: [{ name: 'getStudentSummary', arguments: { student: 'Alumno 3' } }],
    },
  ]);
  // With other arguments (the real name, which the app restores to run it), not the data asked for
  const wrong = { name: 'getStudentSummary', arguments: { student: 'Aya Benali' }, result: {} };
  assertEquals((await handle(post({ results: [wrong] }))).status, 400);

  await handle(post());
  const right = { ...wrong, arguments: { student: 'Alumno 3' } };
  const answered = await handle(post({ results: [right] }));
  assertEquals(answered.status, 200);
  assertStringIncludes(llm.requests.at(-1)?.at(-1)?.content ?? '', 'responde al docente');
  // Only the first trip of each question counts, and the data are taken once
  assertEquals(staff.claims.length, 2);
  assertEquals(store.waiting.size, 0);
  assertEquals((await handle(post({ results: [right] }))).status, 400);
});

Deno.test('neither the administration nor a disabled account has a conversation', async () => {
  const { handle, general, staff, llm } = setup();
  // The counter of the staff would take the administration: the account says no first
  const admin = await handle(post({}, 'token-ada'));
  assertEquals(admin.status, 403);
  assertStringIncludes(await admin.text(), 'Only a student or a teacher');
  general.accounts['marta'] = { role: 'teacher', active: false };
  general.accounts['lucia'] = { role: 'student', active: false };
  for (const token of ['token-marta', 'token-lucia']) {
    const disabled = await handle(post({}, token));
    assertEquals(disabled.status, 403);
    assertStringIncludes(await disabled.text(), 'disabled');
  }
  delete general.accounts['marta'];
  assertEquals((await handle(post())).status, 403);
  assertEquals((await handle(post({}, 'token-nobody'))).status, 401);
  assertEquals(staff.claims, []);
  assertEquals(llm.requests.length, 0);
});

Deno.test('each role has its own limit', async () => {
  const { handle, students, staff, llm } = setup();
  // A student at the limit does not hold the teacher back
  students.wait = 30;
  assertEquals((await handle(post())).status, 200);
  assertEquals((await handle(post({}, 'token-lucia'))).status, 429);
  // Nor the other way round
  students.wait = 0;
  staff.wait = 20;
  const limited = await handle(post());
  assertEquals(limited.status, 429);
  assertEquals(limited.headers.get('Retry-After'), '20');
  assertEquals((await handle(post({}, 'token-lucia'))).status, 200);
  assertEquals(llm.requests.length, 2);
});

Deno.test('an exam of the students never switches off the teacher’s mascot', async () => {
  const { handle, store } = setup();
  store.exam = true;
  assertEquals((await handle(post())).status, 200);
});

Deno.test('code twice: the rule recalled, then the default answer, kept nowhere', async () => {
  const code = answer({ message: 'Toma:\nfunction sum(list) {\n  return 0;\n}', elusion: true });
  const { handle, general, llm } = setup([code, code]);

  const [meta, delta, done] = await events(await handle(post({ language: 'ca' })));

  assertEquals(delta, { type: 'delta', text: TEACHER_DEFAULT_ANSWERS.ca });
  assertEquals(meta['elusion'], true);
  assertEquals(done['interactionId'], null);
  assertEquals(llm.requests.length, 2);
  assertStringIncludes(llm.requests[1].at(-1)?.content ?? '', 'banco de ejercicios');
  assertEquals(general.touched, []);
});

Deno.test('asked for the solution, the next joke of the tab', async () => {
  const { handle } = setup([answer({ elusion: true, reaction: 'wink' })]);
  const session = [{ studentMessage: 'Dame la solución', transcript: 'No.', elusion: true }];
  const [meta] = await events(await handle(post({ session })));
  assertEquals(meta['elusion'], true);
  // The next joke of the rotation after the one of the tab, whatever the model chose
  assertEquals(meta['reaction'], elusionReaction(session));
});

Deno.test('without a provider or with it down, the teacher’s mascot says so', async () => {
  const { handle, store } = setup([new ProviderError('down')]);
  assertEquals((await handle(post())).status, 503);
  store.setting = null;
  assertEquals((await handle(post())).status, 503);
});
