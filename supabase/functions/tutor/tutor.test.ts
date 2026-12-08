import { assertEquals, assertStringIncludes } from '@std/assert';

import type { ModelEndpoint, ProviderSetting } from '../_shared/provider-setting.ts';
import type {
  AnswerStore,
  AttemptActivity,
  GeneralStore,
  NewAnswer,
  RecordedAnswer,
  RecordOutcome,
  TutorAttempt,
} from './answer-store.ts';
import type { RunOutcome, RunRequest } from '../../../src/app/data/code-runner/run-result.ts';
import type { CodeSandbox } from '../_shared/code-sandbox.ts';
import type { StaffRequestKind, StaffRequests } from '../_shared/staff-requests.ts';
import type { StudentRequestKind, StudentRequests } from '../_shared/student-requests.ts';
import { TUTOR_OFF_HEADER, type ToolRequest } from '../../../src/app/data/tutor/tutor-contract.ts';
import { MAX_BODY_BYTES } from '../_shared/http.ts';
import { type ChatMessage, type LlmProvider, ProviderError } from '../_shared/llm-provider.ts';
import {
  DEFAULT_ANSWERS,
  MAX_MESSAGE_LENGTH,
  TUTOR_CALLS_PER_DAY,
  TUTOR_CALLS_PER_MINUTE,
  TUTOR_PREVIEWS_PER_DAY,
  TUTOR_PREVIEWS_PER_MINUTE,
  createTutorHandler,
} from './tutor.ts';
import { PROMPT_VERSION } from './prompt.ts';

const ATTEMPT_ID = '70000000-0000-4000-8000-000000000012';
const REQUEST_ID = 'a0000000-0000-4000-8000-000000000001';
const CODE = 'function sum(v) { return 0; }';
const FLASH: ModelEndpoint = {
  baseUrl: 'https://llm.test/v1',
  model: 'flash',
  keySecret: 'AI_API_KEY',
  responseFormat: 'json_schema',
};

const ATTEMPT: TutorAttempt = {
  userId: 'hugo',
  ownerActive: true,
  status: 'in_progress',
  open: true,
  currentCode: CODE,
  exercise: {
    title: 'Suma',
    statement: 'Escribe una función `sum`.',
    topics: [],
    sourceLocale: 'es',
    translations: {},
    functionName: 'sum',
    parameters: [],
    tests: [{ id: 't1', input: [[1, 2, 3]], expectedOutput: 6, isHidden: false }],
  },
  lastRun: null,
  previous: [],
};

/** A moment `ms` before now, as the database gives it. */
function ago(ms: number): string {
  return new Date(Date.now() - ms).toISOString();
}

/** The test `t1` failing in the last three runs, with the code saved a while ago. */
const FAILING: AttemptActivity = {
  updatedAt: ago(60_000),
  thresholds: { maxRepeatedFailures: 3, maxIdleMinutes: 4 },
  events: [40_000, 30_000, 20_000].map((ms) => ({
    type: 'run' as const,
    timestamp: ago(ms),
    detail: { failedTestIds: ['t1'] },
  })),
  lastTurnAt: null,
};

/** An intervention for repeated failures, which `FAILING` holds. */
const PROACTIVE = { kind: 'proactive', reason: 'failures' };

const GOOD = JSON.stringify({
  message: '¿Qué valor tiene el total antes del bucle?',
  emotion: 'encouragement',
  intensity: 2,
  reaction: 'thinking',
  elusion: false,
});

/** A store in memory: Hugo signs in with `token-hugo`. */
class FakeStore implements AnswerStore {
  attempt: TutorAttempt | null = ATTEMPT;
  /** What the reason of an intervention is checked against: repeated failures by default. */
  activity: AttemptActivity | null = FAILING;
  answers: RecordedAnswer[] = [];
  /** The queries each request waits for, by request and user. */
  readonly waiting = new Map<string, readonly ToolRequest[]>();
  setting: ProviderSetting | null = { models: [FLASH] };
  outcome: RecordOutcome | null = null;
  readonly recorded: NewAnswer[] = [];
  /** Whether a group of the student is in exam mode (D-150): none, unless a test says so. */
  exam = false;

  userOf(token: string) {
    return Promise.resolve(token === 'token-hugo' ? 'hugo' : null);
  }
  inExamMode(userId: string) {
    return Promise.resolve(this.exam && userId === 'hugo');
  }
  findAttempt(attemptId: string) {
    return Promise.resolve(attemptId === ATTEMPT_ID ? this.attempt : null);
  }
  findActivity(attemptId: string) {
    return Promise.resolve(attemptId === ATTEMPT_ID ? this.activity : null);
  }
  findAnswer(requestId: string) {
    return Promise.resolve(this.answers.find((answer) => answer.id === `i-${requestId}`) ?? null);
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
  recordAnswer(answer: NewAnswer): Promise<RecordOutcome> {
    this.recorded.push(answer);
    return Promise.resolve(
      this.outcome ?? { status: 'recorded', interactionId: answer.answer ? 'i-new' : null },
    );
  }
}

/** The general conversation, which these tests never reach: every request carries an attempt. */
const NO_GENERAL: GeneralStore = {
  accountOf: () => Promise.reject(new Error('Not the general conversation')),
  recentTurns: () => Promise.reject(new Error('Not the general conversation')),
  findGeneralAnswer: () => Promise.reject(new Error('Not the general conversation')),
  recordGeneralAnswer: () => Promise.reject(new Error('Not the general conversation')),
};

/** The limits of the turns of a student: free, unless `wait` says how long to wait. */
class FakeStudents implements StudentRequests {
  wait = 0;
  readonly claims: [string, StudentRequestKind, number, number | undefined][] = [];

  claim(userId: string, kind: StudentRequestKind, perMinute: number, perDay?: number) {
    this.claims.push([userId, kind, perMinute, perDay]);
    return Promise.resolve(this.wait);
  }
}

/** The limit of the staff: Hugo is a teacher here, unless `teacher` says otherwise. */
class FakeStaff implements StaffRequests {
  teacher = true;
  wait = 0;
  readonly claims: [string, StaffRequestKind, number, number | undefined][] = [];

  claim(userId: string, kind: StaffRequestKind, perMinute: number, perDay?: number) {
    this.claims.push([userId, kind, perMinute, perDay]);
    return Promise.resolve(this.teacher ? this.wait : null);
  }
}

/** A model that answers what the test says, one answer per call, and remembers what it got. */
class FakeProvider implements LlmProvider {
  readonly model = 'flash';
  readonly requests: ChatMessage[][] = [];
  constructor(private readonly answers: (string | Error)[]) {}
  complete(messages: readonly ChatMessage[]) {
    this.requests.push([...messages]);
    const answer = this.answers.shift() ?? GOOD;
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  }
}

/** A sandbox where the code returns 0 for every example, and that remembers what it got. */
class FakeSandbox implements CodeSandbox {
  readonly requests: RunRequest[] = [];
  outcome: RunOutcome = { outcomes: [{ ok: true, value: 0 }] };
  run(request: RunRequest) {
    this.requests.push(request);
    return Promise.resolve(this.outcome);
  }
}

function setup(answers: (string | Error)[] = [GOOD]) {
  const store = new FakeStore();
  const llm = new FakeProvider(answers);
  const sandbox = new FakeSandbox();
  const settings: ProviderSetting[] = [];
  const students = new FakeStudents();
  const staff = new FakeStaff();
  const handle = createTutorHandler({
    store,
    general: NO_GENERAL,
    students,
    staff,
    providerFor: (setting) => {
      settings.push(setting);
      return llm;
    },
    sandbox,
  });
  return { store, students, staff, llm, settings, handle, sandbox };
}

function post(body: Record<string, unknown> = {}, token: string | null = 'token-hugo'): Request {
  return new Request('http://functions.test/tutor', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify({
      requestId: REQUEST_ID,
      attemptId: ATTEMPT_ID,
      kind: 'hint',
      code: CODE,
      language: 'es',
      ...body,
    }),
  });
}

Deno.test('a hint asks the model at the next level and answers meta, delta and done', async () => {
  const { handle, store, llm, settings } = setup();
  store.attempt = {
    ...ATTEMPT,
    previous: [
      {
        trigger: 'hint',
        hintLevel: 1,
        studentMessage: null,
        transcript: 'Mira el bucle.',
        emotion: 'encouragement',
        intensity: 2,
        elusion: false,
        actions: [],
      },
    ],
  };

  const before = Date.now();
  const response = await handle(post());

  assertEquals(response.status, 200);
  assertEquals(await response.json(), {
    events: [
      {
        type: 'meta',
        emotion: 'encouragement',
        intensity: 2,
        hintLevel: 2,
        reaction: 'thinking',
        elusion: false,
      },
      { type: 'delta', text: '¿Qué valor tiene el total antes del bucle?' },
      {
        type: 'done',
        interactionId: 'i-new',
        silent: false,
        answeredBy: { promptVersion: PROMPT_VERSION, model: 'flash' },
      },
    ],
  });
  assertEquals(settings, [{ models: [FLASH] }]);
  assertStringIncludes(llm.requests[0].at(-1)!.content, 'Usa el nivel 2.');
  // Its event takes the time the request arrived, not that of the answer (D-090)
  const [{ askedAt, ...recorded }] = store.recorded;
  assertEquals(Date.parse(askedAt) >= before && Date.parse(askedAt) <= Date.now(), true);
  assertEquals(recorded, {
    attemptId: ATTEMPT_ID,
    requestId: REQUEST_ID,
    trigger: 'hint',
    hintLevel: 2,
    studentMessage: null,
    answer: {
      message: '¿Qué valor tiene el total antes del bucle?',
      emotion: 'encouragement',
      intensity: 2,
      reaction: 'thinking',
      elusion: false,
    },
    promptVersion: PROMPT_VERSION,
    model: 'flash',
    rejected: 0,
  });
});

Deno.test(
  'saying again that they are stuck raises the level without asking for a hint',
  async () => {
    const { handle, store, llm } = setup();
    store.attempt = {
      ...ATTEMPT,
      previous: [
        {
          trigger: 'question',
          hintLevel: 1,
          studentMessage: 'No me acuerdo de cómo se empieza',
          transcript: '¿Qué palabra crees que declara una función?',
          emotion: 'encouragement',
          intensity: 2,
          elusion: false,
          actions: [],
        },
      ],
    };

    const { events } = await (await handle(post({ kind: 'question', message: 'Ni idea' }))).json();

    assertEquals(events[0].hintLevel, 2);
    assertEquals(store.recorded[0].hintLevel, 2);
    assertStringIncludes(llm.requests[0].at(-1)!.content, 'usa como mucho el nivel 2.');
    assertStringIncludes(
      llm.requests[0].at(-1)!.content,
      'Nota: el alumno dice que no sabe seguir',
    );
    // The earlier turn goes before the request, as a turn of the chat
    assertEquals(
      llm.requests[0].map((message) => message.role),
      ['system', 'user', 'assistant', 'user'],
    );
  },
);

Deno.test('the empty skeleton of the exercise gets through; anything in it does not', async () => {
  const skeleton =
    'Así empieza:\n```js\nfunction sum(numbers) {\n}\n```\nDentro, recorre el numbers.';
  const filled = '```js\nfunction sum(numbers) {\n  return 0;\n}\n```';
  const reply = (message: string) => JSON.stringify({ ...JSON.parse(GOOD), message });
  const { handle, store } = setup([reply(skeleton), reply(filled), reply(filled)]);

  const { events } = await (await handle(post({ kind: 'question', message: 'No sé' }))).json();
  assertEquals(events[1], { type: 'delta', text: skeleton });
  assertEquals(store.recorded[0].rejected, 0);

  await handle(post({ requestId: 'a0000000-0000-4000-8000-000000000002' }));
  assertEquals(store.recorded[1].rejected, 2);
  assertEquals(store.recorded[1].answer?.message, DEFAULT_ANSWERS.es);
});

Deno.test('a question keeps what the student asked and answers in their language', async () => {
  const { handle, store, llm } = setup();

  const response = await handle(
    post({ kind: 'question', message: '  What is a loop?  ', language: 'en' }),
  );

  assertEquals(response.status, 200);
  assertEquals(store.recorded[0].studentMessage, 'What is a loop?');
  assertEquals(store.recorded[0].hintLevel, 1);
  // A page loaded before 7.4i1 sends no channel: the question is kept without one
  assertEquals(store.recorded[0].channel, undefined);
  assertStringIncludes(llm.requests[0][0].content, 'Respondes SIEMPRE en inglés (English)');
});

Deno.test(
  'a question keeps how it arrived, and only a question has a channel (7.4i1)',
  async () => {
    const { handle, store } = setup();

    const response = await handle(post({ kind: 'question', message: 'Hola', channel: 'call' }));

    assertEquals(response.status, 200);
    assertEquals(store.recorded[0].channel, 'call');
    assertEquals((await handle(post({ kind: 'hint', channel: 'typed' }))).status, 400);
    assertEquals(
      (await handle(post({ kind: 'question', message: 'Hola', channel: 'shouted' }))).status,
      400,
    );
  },
);

Deno.test('an answer without a reaction of the catalog leaves it out of meta', async () => {
  const { handle } = setup([JSON.stringify({ ...JSON.parse(GOOD), reaction: 'stone' })]);
  const { events } = await (await handle(post())).json();
  assertEquals(events[0], {
    type: 'meta',
    emotion: 'encouragement',
    intensity: 2,
    hintLevel: 1,
    elusion: false,
  });
});

Deno.test('broken JSON or code is asked once more, reinforcing the rule', async () => {
  const withCode = JSON.stringify({ ...JSON.parse(GOOD), message: 'Escribe:\nlet total = 0;' });
  const { handle, llm, store } = setup(['{"message": ', GOOD, withCode, GOOD]);

  // Broken JSON, then good
  assertEquals((await handle(post())).status, 200);
  assertEquals(llm.requests.length, 2);
  assertStringIncludes(llm.requests[1][3].content, 'no era un objeto JSON');
  assertEquals(store.recorded[0].rejected, 1);

  // Code, then good
  await handle(post({ requestId: 'a0000000-0000-4000-8000-000000000002' }));
  assertEquals(llm.requests.length, 4);
  assertStringIncludes(llm.requests[3][3].content, 'incluía código');
  assertEquals(store.recorded[1].answer?.message, '¿Qué valor tiene el total antes del bucle?');
  assertEquals(store.recorded[1].rejected, 1);
});

Deno.test(
  'after two bad answers the tutor gives the default one, in the language of the request',
  async () => {
    const { handle, store } = setup(['nope', 'nope again']);

    const { events } = await (await handle(post({ language: 'ca' }))).json();

    assertEquals(events[0], {
      type: 'meta',
      emotion: 'encouragement',
      intensity: 1,
      hintLevel: 1,
      elusion: false,
    });
    assertEquals(events[1], { type: 'delta', text: DEFAULT_ANSWERS.ca });
    assertEquals(store.recorded[0].answer?.message, DEFAULT_ANSWERS.ca);
    assertEquals(store.recorded[0].rejected, 2);
  },
);

Deno.test(
  'a request for the solution answered twice with code stays an elusion in the default answer',
  async () => {
    const leak = JSON.stringify({
      ...JSON.parse(GOOD),
      message: 'Toma:\nreturn v.reduce((a, b) => a + b, 0);',
      elusion: true,
    });
    const { handle, store } = setup([leak, leak]);

    const { events } = await (
      await handle(post({ kind: 'question', message: 'Dame la solución' }))
    ).json();

    assertEquals(events[0].elusion, true);
    assertEquals(events[1], { type: 'delta', text: DEFAULT_ANSWERS.es });
    assertEquals(store.recorded[0].answer?.elusion, true);
    assertEquals(store.recorded[0].rejected, 2);
  },
);

Deno.test(
  "a request for the solution gets the next joke of the attempt, not the model's (2.5)",
  async () => {
    const elusion = JSON.stringify({
      ...JSON.parse(GOOD),
      message: '¿Qué crees que hace el bucle?',
      emotion: 'surprise',
      reaction: 'secret',
      elusion: true,
    });
    const turn = {
      trigger: 'question' as const,
      hintLevel: 1 as const,
      studentMessage: 'Dame la solución',
      transcript: 'Ni hablar.',
      emotion: 'surprise' as const,
      intensity: 3 as const,
      elusion: true,
      actions: [],
    };
    const { handle, store } = setup([elusion, elusion, GOOD]);

    const first = await (
      await handle(post({ kind: 'question', message: 'Dame la solución' }))
    ).json();
    assertEquals(first.events[0].reaction, 'wink');

    store.attempt = { ...ATTEMPT, previous: [turn, { ...turn, elusion: false }, turn] };
    const third = await (
      await handle(
        post({
          kind: 'question',
          message: 'Dame la solución',
          requestId: 'a0000000-0000-4000-8000-000000000002',
        }),
      )
    ).json();
    assertEquals(third.events[0].reaction, 'seriously');

    // Any other answer keeps the reaction the model chose
    const other = await (
      await handle(post({ kind: 'hint', requestId: 'a0000000-0000-4000-8000-000000000003' }))
    ).json();
    assertEquals(other.events[0].reaction, 'thinking');
  },
);

Deno.test(
  'an intervention of the tutor may keep quiet, and does after two bad answers',
  async () => {
    const quiet = JSON.stringify({ ...JSON.parse(GOOD), message: '' });
    const { handle, store } = setup([quiet, 'nope', 'nope again']);

    const first = await (await handle(post(PROACTIVE))).json();
    assertEquals(first.events, [{ type: 'done', interactionId: null, silent: true }]);
    assertEquals(store.recorded[0].answer, null);
    // Kept quiet, with its reason: its event says the tutor stepped in (2.8)
    assertEquals(store.recorded[0].reason, 'failures');

    const second = await (
      await handle(post({ ...PROACTIVE, requestId: 'a0000000-0000-4000-8000-000000000002' }))
    ).json();
    assertEquals(second.events, [{ type: 'done', interactionId: null, silent: true }]);
    assertEquals(store.recorded[1].answer, null);
  },
);

Deno.test(
  'a retry of a request already answered gets that answer, without asking the model',
  async () => {
    const { handle, store, llm } = setup();
    store.answers = [
      {
        id: `i-${REQUEST_ID}`,
        attemptId: ATTEMPT_ID,
        hintLevel: 2,
        emotion: 'joy',
        intensity: 1,
        transcript: 'Ya te lo dije: mira el bucle.',
        elusion: true,
        actions: [],
        // Kept with an earlier version: the retry says the one that answered, not the current one
        answeredBy: { promptVersion: 'v9', model: 'old-model' },
      },
    ];

    const { events } = await (await handle(post())).json();

    assertEquals(events, [
      { type: 'meta', emotion: 'joy', intensity: 1, hintLevel: 2, elusion: true },
      { type: 'delta', text: 'Ya te lo dije: mira el bucle.' },
      {
        type: 'done',
        interactionId: `i-${REQUEST_ID}`,
        silent: false,
        answeredBy: { promptVersion: 'v9', model: 'old-model' },
      },
    ]);
    assertEquals(llm.requests.length, 0);
    assertEquals(store.recorded.length, 0);

    // The id of a request of another attempt is not a way to read its answer
    store.answers = [{ ...store.answers[0], attemptId: 'another' }];
    assertEquals((await handle(post())).status, 400);
  },
);

Deno.test('the same request twice at once gets the answer kept first', async () => {
  const { handle, store } = setup();
  store.outcome = { status: 'duplicate' };
  store.recordAnswer = (answer) => {
    store.answers.push({
      id: `i-${answer.requestId}`,
      attemptId: ATTEMPT_ID,
      hintLevel: 1,
      emotion: 'joy',
      intensity: 3,
      transcript: 'La primera.',
      elusion: false,
      actions: [],
      answeredBy: { promptVersion: PROMPT_VERSION },
    });
    return Promise.resolve({ status: 'duplicate' });
  };

  const { events } = await (await handle(post())).json();
  assertEquals(events[1], { type: 'delta', text: 'La primera.' });

  store.recordAnswer = () => Promise.resolve({ status: 'duplicate' });
  store.answers = [];
  assertEquals((await handle(post())).status, 500);
});

Deno.test('the tutor needs a session, a valid request and an attempt of the caller', async () => {
  const { handle, store } = setup();

  assertEquals((await handle(post({}, null))).status, 401);
  assertEquals((await handle(post({}, 'token-other'))).status, 401);
  assertEquals((await handle(post({ kind: 'question' }))).status, 400);
  assertEquals((await handle(post({ kind: 'hint', message: 'Hola' }))).status, 400);
  assertEquals((await handle(post({ language: 'fr' }))).status, 400);
  assertEquals((await handle(post({ requestId: 'x' }))).status, 400);
  assertEquals(
    (await handle(post({ kind: 'question', message: 'x'.repeat(MAX_MESSAGE_LENGTH + 1) }))).status,
    400,
  );
  const notJson = new Request('http://functions.test/tutor', {
    method: 'POST',
    headers: { Authorization: 'Bearer token-hugo' },
    body: '{',
  });
  assertEquals((await handle(notJson)).status, 400);
  assertEquals((await handle(post({ attemptId: crypto.randomUUID() }))).status, 404);

  store.attempt = { ...ATTEMPT, userId: 'lucia' };
  assertEquals((await handle(post())).status, 404);
  store.attempt = { ...ATTEMPT, ownerActive: false };
  assertEquals((await handle(post())).status, 403);
  store.attempt = { ...ATTEMPT, status: 'submitted' };
  assertEquals((await handle(post())).status, 409);
});

Deno.test('an attempt its student no longer sees has no tutor, nor counts', async () => {
  const { handle, store, students, llm } = setup();
  // Its block was hidden or is not open yet, or the student left the group
  store.attempt = { ...ATTEMPT, open: false };

  assertEquals((await handle(post())).status, 403);
  assertEquals(students.claims, []);
  assertEquals(llm.requests.length, 0);
});

Deno.test(
  'in an exam the tutor never answers: a hint, a query halfway, an intervention (D-150)',
  async () => {
    const { handle, store, students, llm, sandbox } = setup([ASKS_PROGRESS]);
    // The question asks for data, and the teacher switches the exam mode on before they arrive
    await handle(post(QUESTION));
    assertEquals(store.waiting.size, 1);
    const recorded = store.recorded.length;
    const tried = sandbox.requests.length;
    store.exam = true;

    for (const body of [{}, { ...QUESTION, results: PROGRESS }, PROACTIVE]) {
      const response = await handle(post(body));
      assertEquals(response.status, 403);
      assertEquals(response.headers.get(TUTOR_OFF_HEADER), 'exam');
    }
    // Neither counted, nor asked, nor tried, nor kept: the queries still wait for nothing
    assertEquals(students.claims.length, 1);
    assertEquals(llm.requests.length, 1);
    assertEquals(sandbox.requests.length, tried);
    assertEquals(store.recorded.length, recorded);
    assertEquals(store.waiting.size, 1);
  },
);

Deno.test('an answer kept before the exam is not given back during it (D-150)', async () => {
  const { handle, store } = setup();
  await handle(post());
  store.answers.push({
    id: `i-${REQUEST_ID}`,
    attemptId: ATTEMPT_ID,
    hintLevel: 1,
    emotion: 'joy',
    intensity: 2,
    transcript: 'Mira la línea 1.',
    elusion: false,
    actions: [],
    answeredBy: { promptVersion: PROMPT_VERSION },
  });
  store.exam = true;

  assertEquals((await handle(post())).status, 403);
});

Deno.test('a teacher tries an exercise in the exam mode of their own groups (D-150)', async () => {
  const { handle, store } = setup();
  // Only the students of the group lose the tutor: a preview has no attempt, nor group
  store.exam = true;

  assertEquals((await handle(postPreview())).status, 200);
});

Deno.test('a turn is counted before the model is called, per minute and per day', async () => {
  const { handle, students, llm } = setup();

  assertEquals((await handle(post())).status, 200);
  assertEquals(students.claims, [['hugo', 'tutor', TUTOR_CALLS_PER_MINUTE, TUTOR_CALLS_PER_DAY]]);
  assertEquals(llm.requests.length, 1);
});

Deno.test('past its limit, the tutor says how long to wait and asks nothing', async () => {
  const { handle, students, llm, sandbox } = setup();
  students.wait = 40;

  const response = await handle(post({ requestId: crypto.randomUUID() }));

  assertEquals(response.status, 429);
  assertEquals(response.headers.get('Retry-After'), '40');
  assertEquals(llm.requests.length, 0);
  // Nor is the code tried: that costs CPU too
  assertEquals(sandbox.requests.length, 0);
});

Deno.test('a turn the provider fails, or that only asks for data, counts too', async () => {
  const down = setup([new ProviderError('The model answered 503', 503)]);
  assertEquals((await down.handle(post())).status, 503);
  assertEquals(down.students.claims.length, 1);

  const asks = setup([ASKS_PROGRESS]);
  await asks.handle(post(QUESTION));
  assertEquals(asks.students.claims.length, 1);
});

Deno.test('a request already answered is given back without counting again', async () => {
  const { handle, store, students } = setup();
  store.answers.push({
    id: `i-${REQUEST_ID}`,
    attemptId: ATTEMPT_ID,
    hintLevel: 1,
    emotion: 'joy',
    intensity: 2,
    transcript: 'Mira la línea 1.',
    elusion: false,
    actions: [],
    answeredBy: { promptVersion: PROMPT_VERSION },
  });

  assertEquals((await handle(post())).status, 200);
  assertEquals(students.claims, []);
});

Deno.test('a body past the limit is not read', async () => {
  const { handle, llm } = setup();
  const huge = new Request('http://functions.test/tutor', {
    method: 'POST',
    headers: { Authorization: 'Bearer token-hugo' },
    body: JSON.stringify({ code: 'x'.repeat(MAX_BODY_BYTES) }),
  });

  assertEquals((await handle(huge)).status, 413);
  assertEquals(llm.requests.length, 0);
});

Deno.test('without a provider, or when it fails, the tutor is unavailable', async () => {
  const unset = setup();
  unset.store.setting = null;
  assertEquals((await unset.handle(post())).status, 503);

  const down = setup([new ProviderError('The model answered 503', 503)]);
  assertEquals((await down.handle(post())).status, 503);
  assertEquals(down.store.recorded.length, 0);

  const broken = setup([new Error('bug')]);
  assertEquals((await broken.handle(post())).status, 500);
});

Deno.test('an attempt submitted or deleted while the model answered keeps nothing', async () => {
  const { handle, store } = setup();
  store.outcome = { status: 'submitted' };
  assertEquals((await handle(post())).status, 409);
  store.outcome = { status: 'not_found' };
  assertEquals((await handle(post())).status, 404);
});

Deno.test('the tutor answers the preflight and only takes POST', async () => {
  const { handle } = setup();
  const options = await handle(new Request('http://functions.test/tutor', { method: 'OPTIONS' }));
  assertEquals(options.status, 204);
  const get = await handle(new Request('http://functions.test/tutor'));
  assertEquals(get.status, 405);
});

Deno.test(
  'the code is tried with the visible examples only, and the model is told what it does',
  async () => {
    const { handle, store, sandbox, llm } = setup();
    store.attempt = {
      ...ATTEMPT,
      exercise: {
        ...ATTEMPT.exercise,
        tests: [
          ...ATTEMPT.exercise.tests,
          { id: 'hidden', input: [[7, -3, 1]], expectedOutput: 5, isHidden: true },
        ],
      },
    };
    sandbox.outcome = {
      outcomes: [{ ok: false, error: 'ReferenceError: PIKACHU is not defined' }],
    };

    await handle(post({ code: 'function sum(v) { PIKACHU }' }));

    assertEquals(sandbox.requests, [
      { code: 'function sum(v) { PIKACHU }', functionName: 'sum', inputs: [[[1, 2, 3]]] },
    ]);
    assertStringIncludes(
      llm.requests[0].at(-1)!.content,
      'sum([1,2,3]) lanza un error: ReferenceError: PIKACHU is not defined (se esperaba 6)',
    );
  },
);

Deno.test('without code there is nothing to try', async () => {
  const { handle, sandbox, llm } = setup();

  await handle(post({ code: '   ' }));

  assertEquals(sandbox.requests.length, 0);
  assertStringIncludes(llm.requests[0].at(-1)!.content, '(no hay código que probar)');
});

// Tools (2.5e)

const QUESTION = { kind: 'question', message: '¿Cuántos me quedan?' };
const ASKS_PROGRESS = JSON.stringify({
  message: 'Voy a mirarlo.',
  emotion: 'joy',
  intensity: 2,
  reaction: 'thinking',
  elusion: false,
  query: { getMyProgress: {} },
});
const PROGRESS = [{ name: 'getMyProgress', arguments: {}, result: { pending: 4 } }];

Deno.test(
  'the model asks for data first: the app gets the queries and nothing is kept',
  async () => {
    const { store, handle } = setup([ASKS_PROGRESS]);
    const response = await handle(post(QUESTION));
    assertEquals(response.status, 200);
    assertEquals(await response.json(), {
      events: [{ type: 'query', calls: [{ name: 'getMyProgress', arguments: {} }] }],
    });
    assertEquals(store.recorded, []);
  },
);

Deno.test('with the results, the model answers with the data, once', async () => {
  // Asking again for data is not taken: its message is the answer
  const { store, students, llm, handle } = setup([ASKS_PROGRESS, ASKS_PROGRESS]);
  await handle(post(QUESTION));
  llm.requests.length = 0;
  const response = await handle(post({ ...QUESTION, results: PROGRESS }));
  // The same turn goes on: it was counted when it was asked
  assertEquals(students.claims.length, 1);
  const { events } = await response.json();
  assertEquals(events[1], { type: 'delta', text: 'Voy a mirarlo.' });
  assertEquals(llm.requests.length, 1);
  const sent = llm.requests[0];
  assertEquals(JSON.parse(sent.at(-2)!.content), { message: '', query: { getMyProgress: {} } });
  assertStringIncludes(sent.at(-1)!.content, '<resultado_consulta>');
  assertStringIncludes(sent.at(-1)!.content, 'getMyProgress: {"pending":4}');
  assertEquals(store.recorded.length, 1);
});

Deno.test('what the chat draws takes the data of its query, and is kept (7.4k4b)', async () => {
  const drawing = JSON.stringify({
    message: 'Te quedan cuatro. ¿Seguimos?',
    emotion: 'joy',
    intensity: 2,
    reaction: 'applause',
    elusion: false,
    actions: {
      showData: { query: 'getMyProgress', as: 'progress' },
      suggestReplies: { replies: ['Ponme el siguiente', 'Gracias'] },
    },
  });
  const { store, handle } = setup([ASKS_PROGRESS, drawing]);
  await handle(post(QUESTION));
  const { events } = await (await handle(post({ ...QUESTION, results: PROGRESS }))).json();
  const actions = [
    {
      name: 'showData',
      arguments: { query: 'getMyProgress', as: 'progress' },
      data: { pending: 4 },
    },
    { name: 'suggestReplies', arguments: { replies: ['Ponme el siguiente', 'Gracias'] } },
  ];
  assertEquals(events[0].actions, actions);
  assertEquals<unknown>(store.recorded[0].answer?.actions, actions);
});

Deno.test(
  'drawing what it has not looked up asks for it first, then draws it (7.4k4b)',
  async () => {
    const drawing = JSON.stringify({
      ...JSON.parse(GOOD),
      message: 'Aquí tienes tu progreso.',
      actions: {
        showData: { query: 'getMyProgress', as: 'bar' },
        suggestReplies: { replies: ['Vale', 'Gracias'] },
      },
    });
    const { store, handle, llm } = setup([drawing, drawing]);
    const first = await (await handle(post(QUESTION))).json();
    assertEquals(first.events, [
      { type: 'query', calls: [{ name: 'getMyProgress', arguments: {} }] },
    ]);
    assertEquals(store.recorded, []);

    const second = await (await handle(post({ ...QUESTION, results: PROGRESS }))).json();
    assertEquals(llm.requests.length, 2);
    assertEquals(second.events[0].actions[0], {
      name: 'showData',
      arguments: { query: 'getMyProgress', as: 'bar' },
      data: { pending: 4 },
    });
    assertEquals(store.recorded.length, 1);
  },
);

Deno.test('what the chat would draw without data of this answer is dropped (7.4k4b)', async () => {
  const drawing = (actions: object) =>
    JSON.stringify({ ...JSON.parse(GOOD), message: 'Así vas.', actions });
  const { store, handle } = setup([
    drawing({ showData: { query: 'getDeadlines', as: 'table' } }),
    drawing({
      showData: { query: 'getDeadlines', as: 'table' },
      suggestReplies: { replies: ['let x = 1;', 'Vale'] },
      pointAt: { target: 'hiddenTests' },
    }),
  ]);
  // A hint cannot look anything up: what it would draw goes
  const first = await (await handle(post())).json();
  assertEquals('actions' in first.events[0], false);
  assertEquals(store.recorded[0].answer?.message, 'Así vas.');
  assertEquals('actions' in (store.recorded[0].answer ?? {}), false);

  // A reply with code is dropped too: the student would send it as their own
  const second = await (
    await handle(post({ requestId: 'a0000000-0000-4000-8000-000000000002' }))
  ).json();
  assertEquals(second.events[0].actions, [
    { name: 'pointAt', arguments: { target: 'hiddenTests' } },
  ]);
});

Deno.test('results are only taken for the queries the request waits for, once', async () => {
  const { store, students, llm, handle } = setup([ASKS_PROGRESS]);

  // Nobody asked for them: the model never sees text handed as data
  assertEquals((await handle(post({ ...QUESTION, results: PROGRESS }))).status, 400);
  assertEquals(llm.requests.length, 0);

  // Asked in another request, by another query, or with other arguments
  await handle(post(QUESTION));
  assertEquals(
    (await handle(post({ ...QUESTION, requestId: crypto.randomUUID(), results: PROGRESS }))).status,
    400,
  );
  store.waiting.set(`${REQUEST_ID} hugo`, [{ name: 'getSettings', arguments: {} }]);
  assertEquals((await handle(post({ ...QUESTION, results: PROGRESS }))).status, 400);
  store.waiting.set(`${REQUEST_ID} hugo`, [
    { name: 'searchExercises', arguments: { text: 'suma' } },
  ]);
  const others = [{ name: 'searchExercises', arguments: { text: 'resta' }, result: [] }];
  assertEquals((await handle(post({ ...QUESTION, results: others }))).status, 400);
  assertEquals(llm.requests.length, 1);

  // And once: the second time there is nothing waiting
  store.waiting.set(`${REQUEST_ID} hugo`, [{ name: 'getMyProgress', arguments: {} }]);
  assertEquals((await handle(post({ ...QUESTION, results: PROGRESS }))).status, 200);
  assertEquals((await handle(post({ ...QUESTION, results: PROGRESS }))).status, 400);
  assertEquals(students.claims.length, 1);
});

Deno.test(
  'if the provider fails with the data in hand, the turn starts again and counts',
  async () => {
    const { store, students, llm, handle } = setup([
      new ProviderError('The model answered 503', 503),
    ]);
    store.waiting.set(`${REQUEST_ID} hugo`, [{ name: 'getMyProgress', arguments: {} }]);

    assertEquals((await handle(post({ ...QUESTION, results: PROGRESS }))).status, 503);
    // The data are not taken twice: a trip that counts no turn is never one to repeat at will
    assertEquals((await handle(post({ ...QUESTION, results: PROGRESS }))).status, 400);
    assertEquals(llm.requests.length, 1);
    assertEquals(students.claims.length, 0);

    // As the app retries: the same request from the start, which takes its turn
    assertEquals((await handle(post(QUESTION))).status, 200);
    assertEquals(students.claims.length, 1);
  },
);

Deno.test('a hint never waits for data', async () => {
  const { store, handle } = setup([ASKS_PROGRESS]);
  const { events } = await (await handle(post())).json();
  assertEquals(events[0].type, 'meta');
  assertEquals(store.recorded.length, 1);
});

Deno.test('results of something that is not a query of the contract are turned down', async () => {
  for (const results of [
    [{ name: 'navigate', arguments: { to: 'settings' }, result: 'ok' }],
    [{ name: 'getMyProgress', arguments: { subject: 3 }, result: {} }],
    [{ name: 'getMyProgress', arguments: {}, result: 'x'.repeat(13_000) }],
    [],
  ]) {
    const { handle } = setup();
    assertEquals((await handle(post({ ...QUESTION, results }))).status, 400);
  }
});

Deno.test('the actions of the answer reach the app and are kept, also for a retry', async () => {
  const withActions = JSON.stringify({
    ...JSON.parse(GOOD),
    actions: { highlightLines: { lines: [{ line: 1, note: 'Mira el valor inicial' }] } },
  });
  const { store, handle } = setup([withActions]);
  const { events } = await (await handle(post())).json();
  const actions = [
    {
      name: 'highlightLines' as const,
      arguments: { lines: [{ line: 1, note: 'Mira el valor inicial' }] },
    },
  ];
  assertEquals(events[0].actions, actions);
  assertEquals<unknown>(store.recorded[0].answer?.actions, actions);

  store.answers.push({
    id: `i-${REQUEST_ID}`,
    attemptId: ATTEMPT_ID,
    hintLevel: 1,
    emotion: 'joy',
    intensity: 2,
    transcript: 'Mira la línea 1.',
    elusion: false,
    actions,
    answeredBy: { promptVersion: PROMPT_VERSION },
  });
  const replayed = await (await handle(post())).json();
  assertEquals(replayed.events[0].actions, actions);
});

Deno.test(
  'what touches the code is checked against the attempt before it reaches the app',
  async () => {
    const fixing = (actions: Record<string, unknown>) =>
      JSON.stringify({ ...JSON.parse(GOOD), actions });
    // The code runs: no fix, nor a submission of an attempt that did not pass (2.5f)
    const { store, handle, sandbox } = setup([
      fixing({
        proposeFix: { line: 1, code: 'function sum(v) { return 0;; }' },
        submitAttempt: {},
      }),
      fixing({ proposeFix: { line: 1, code: 'function sum(v) { return 0; }' }, runTests: {} }),
    ]);
    const first = await (await handle(post())).json();
    assertEquals(first.events[0].actions, undefined);
    assertEquals(store.recorded[0].answer?.actions, undefined);

    // The code does not load, and the fix takes the error away in the sandbox
    sandbox.outcome = { outcomes: [], loadError: { kind: 'invalid_code', message: 'SyntaxError' } };
    const loads = { outcomes: [{ ok: true as const, value: 6 }] };
    sandbox.run = (request) => {
      sandbox.requests.push(request);
      return Promise.resolve(request.code.includes('retrun') ? sandbox.outcome : loads);
    };
    const second = await (
      await handle(
        post({ requestId: REQUEST_ID.replace('1', '2'), code: 'function sum(v) { retrun 0; }' }),
      )
    ).json();
    assertEquals(
      second.events[0].actions.map((action: { name: string }) => action.name),
      ['runTests', 'proposeFix'],
    );
  },
);

/** What the form sends to try «Suma» as a student (4.3e): the exercise and the try so far. */
const PREVIEW = {
  exercise: {
    title: 'Suma',
    statement: 'Escribe una función `sum`.',
    topics: ['Bucles'],
    sourceLocale: 'es',
    translations: {},
    functionName: 'sum',
    parameters: ['values'],
    tests: [
      { input: [[1, 2, 3]], expectedOutput: 6, isHidden: false },
      { input: [[]], expectedOutput: 0, isHidden: true },
    ],
  },
  status: 'tests_failed',
  lastRun: { passed: 1, failed: 1, failedTestIds: ['test-2'] },
  previous: [
    {
      trigger: 'hint',
      hintLevel: 1,
      studentMessage: null,
      transcript: 'Mira el bucle.',
      emotion: 'encouragement',
      intensity: 2,
      elusion: false,
      actions: [],
    },
  ],
};

function postPreview(
  body: Record<string, unknown> = {},
  token: string | null = 'token-hugo',
): Request {
  return new Request('http://functions.test/tutor', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify({
      requestId: REQUEST_ID,
      kind: 'hint',
      code: CODE,
      language: 'es',
      preview: PREVIEW,
      ...body,
    }),
  });
}

Deno.test(
  'a teacher trying an exercise gets the answer of a student, and nothing is kept',
  async () => {
    const { handle, store, staff, llm, sandbox } = setup();

    const response = await handle(postPreview());

    assertEquals(response.status, 200);
    assertEquals(await response.json(), {
      events: [
        {
          type: 'meta',
          emotion: 'encouragement',
          intensity: 2,
          hintLevel: 2,
          reaction: 'thinking',
          elusion: false,
        },
        { type: 'delta', text: '¿Qué valor tiene el total antes del bucle?' },
        {
          type: 'done',
          interactionId: null,
          silent: false,
          answeredBy: { promptVersion: PROMPT_VERSION, model: 'flash' },
        },
      ],
    });
    assertEquals(staff.claims, [
      ['hugo', 'tutor', TUTOR_PREVIEWS_PER_MINUTE, TUTOR_PREVIEWS_PER_DAY],
    ]);
    assertEquals(store.recorded, []);
    // The exercise of the form reaches the model, and only its visible examples are tried
    const prompt = llm.requests[0].map((message) => message.content).join('\n');
    assertStringIncludes(prompt, 'Escribe una función `sum`.');
    assertStringIncludes(prompt, 'Usa el nivel 2.');
    assertEquals(sandbox.requests, [{ code: CODE, functionName: 'sum', inputs: [[[1, 2, 3]]] }]);
  },
);

Deno.test('only an active teacher tries an exercise, within its own limit', async () => {
  const { handle, staff, llm } = setup();

  staff.teacher = false;
  assertEquals((await handle(postPreview())).status, 403);
  staff.teacher = true;
  staff.wait = 25;
  const limited = await handle(postPreview());
  assertEquals(limited.status, 429);
  assertEquals(limited.headers.get('Retry-After'), '25');
  assertEquals(llm.requests.length, 0);
  assertEquals((await handle(postPreview({}, null))).status, 401);
});

Deno.test('a preview needs the exercise, and never an attempt with it', async () => {
  const { handle, staff } = setup();
  const { exercise } = PREVIEW;

  assertEquals((await handle(postPreview({ attemptId: ATTEMPT_ID }))).status, 400);
  assertEquals(
    (await handle(postPreview({ preview: { ...PREVIEW, exercise: { ...exercise, tests: [] } } })))
      .status,
    400,
  );
  assertEquals(
    (
      await handle(
        postPreview({ preview: { ...PREVIEW, exercise: { ...exercise, functionName: ' ' } } }),
      )
    ).status,
    400,
  );
  // The sandbox calls the function by its name: only an identifier
  assertEquals(
    (
      await handle(
        postPreview({
          preview: { ...PREVIEW, exercise: { ...exercise, functionName: 'sum; while (true) {}' } },
        }),
      )
    ).status,
    400,
  );
  assertEquals(
    (await handle(postPreview({ preview: { ...PREVIEW, status: 'submitted' } }))).status,
    400,
  );
  assertEquals((await handle(postPreview({ kind: 'question' }))).status, 400);
  // Nothing invalid counts against the limit
  assertEquals(staff.claims, []);
});

Deno.test('a preview that needs data asks for them before answering', async () => {
  const { handle, store } = setup([ASKS_PROGRESS]);

  const response = await handle(postPreview(QUESTION));

  assertEquals(await response.json(), {
    events: [{ type: 'query', calls: [{ name: 'getMyProgress', arguments: {} }] }],
  });
  assertEquals(store.recorded, []);
});

// Interventions (6.2c, D-065) -----------------------------------------------------------------------

/** What the model answers, with some actions. */
function answering(fields: Record<string, unknown>): string {
  return JSON.stringify({ ...JSON.parse(GOOD), ...fields });
}

Deno.test('only an intervention carries a reason, and it needs one', async () => {
  const { handle, students, llm } = setup();

  assertEquals((await handle(post({ kind: 'proactive' }))).status, 400);
  assertEquals((await handle(post({ reason: 'failures' }))).status, 400);
  assertEquals(
    (await handle(post({ kind: 'question', message: '¿Y ahora?', reason: 'idle' }))).status,
    400,
  );
  assertEquals((await handle(post({ ...PROACTIVE, reason: 'boredom' }))).status, 400);
  const body = await (await handle(post({ kind: 'proactive' }))).json();
  assertStringIncludes(body.message, 'reason?');
  assertEquals(students.claims, []);
  assertEquals(llm.requests.length, 0);
});

Deno.test('the tutor never steps in on its own in a preview', async () => {
  const { handle, staff, llm } = setup();

  assertEquals((await handle(postPreview(PROACTIVE))).status, 400);
  assertEquals((await handle(postPreview({ kind: 'proactive' }))).status, 400);
  assertEquals(staff.claims, []);
  assertEquals(llm.requests.length, 0);
});

Deno.test('a reason the data hold is answered with its facts and kept with it', async () => {
  const { handle, store, llm } = setup();

  const { events } = await (await handle(post(PROACTIVE))).json();

  assertEquals(events[1], { type: 'delta', text: '¿Qué valor tiene el total antes del bucle?' });
  assertEquals(store.recorded[0].trigger, 'proactive');
  assertEquals(store.recorded[0].reason, 'failures');
  const request = llm.requests[0].at(-1)!.content;
  assertStringIncludes(
    request,
    'porque el ejemplo sum([1,2,3]) lleva 3 ejecuciones seguidas fallando',
  );
});

Deno.test(
  'a reason the data do not hold keeps quiet, without the model, but counts the turn',
  async () => {
    const { handle, store, students, llm } = setup();
    // Two failures: one short of the threshold
    store.activity = { ...FAILING, events: FAILING.events.slice(1) };

    const response = await handle(post(PROACTIVE));

    assertEquals(response.status, 200);
    assertEquals(await response.json(), {
      events: [{ type: 'done', interactionId: null, silent: true }],
    });
    assertEquals(llm.requests.length, 0);
    assertEquals(store.recorded, []);
    assertEquals(students.claims.length, 1);

    // Another reason than the one that holds, and an attempt gone meanwhile
    store.activity = FAILING;
    await handle(post({ ...PROACTIVE, reason: 'achievement' }));
    store.activity = null;
    await handle(post(PROACTIVE));
    assertEquals(llm.requests.length, 0);
    assertEquals(store.recorded, []);
  },
);

Deno.test('the cooldown of the server ends 2 minutes after a question', async () => {
  const { handle, store, llm } = setup();

  store.activity = { ...FAILING, lastTurnAt: ago(100_000) };
  await handle(post(PROACTIVE));
  assertEquals(llm.requests.length, 0);

  store.activity = { ...FAILING, lastTurnAt: ago(130_000) };
  await handle(post(PROACTIVE));
  assertEquals(llm.requests.length, 1);
});

Deno.test('an intervention uses the level reached and never raises it', async () => {
  const { handle, store, llm } = setup();
  store.attempt = {
    ...ATTEMPT,
    previous: [
      {
        trigger: 'hint',
        hintLevel: 2,
        studentMessage: null,
        transcript: 'Mira el bucle.',
        emotion: 'encouragement',
        intensity: 2,
        elusion: false,
        actions: [],
      },
    ],
  };

  const { events } = await (await handle(post(PROACTIVE))).json();

  assertEquals(events[0].hintLevel, 2);
  assertEquals(store.recorded[0].hintLevel, 2);
  assertStringIncludes(llm.requests[0].at(-1)!.content, 'en el nivel 2');
});

Deno.test('an intervention does nothing but talk: no actions, no skeleton', async () => {
  const { handle, store } = setup([
    answering({
      actions: { highlightLines: { lines: [{ line: 1 }] }, runTests: {} },
      skeleton: ['values'],
    }),
  ]);

  const { events } = await (await handle(post(PROACTIVE))).json();

  assertEquals(events[0].actions, undefined);
  assertEquals(events[1].text.includes('```'), false);
  assertEquals(store.recorded[0].answer?.actions, undefined);
});

Deno.test('a slip of writing gets its fix in an intervention for failures only', async () => {
  const slipped = 'function sum(v) { retrun 0; }';
  const fix = { proposeFix: { line: 1, code: 'function sum(v) { return 0; }' } };
  const { handle, store, sandbox, llm } = setup([answering({ actions: fix }), answering({})]);
  sandbox.outcome = { outcomes: [], loadError: { kind: 'invalid_code', message: 'SyntaxError' } };
  const loads = { outcomes: [{ ok: true as const, value: 6 }] };
  sandbox.run = (request) => {
    sandbox.requests.push(request);
    return Promise.resolve(request.code.includes('retrun') ? sandbox.outcome : loads);
  };

  const failures = await (await handle(post({ ...PROACTIVE, code: slipped }))).json();
  assertEquals(
    failures.events[0].actions.map((action: { name: string }) => action.name),
    ['proposeFix'],
  );
  assertStringIncludes(llm.requests[0].at(-1)!.content, 'propón además el arreglo con proposeFix');

  // A pause: the slip is not what brought the tutor, and it offers no fix, not even the server's
  store.activity = { ...FAILING, events: [], updatedAt: ago(5 * 60_000) };
  const idle = await (
    await handle(
      post({
        kind: 'proactive',
        reason: 'idle',
        code: slipped,
        requestId: REQUEST_ID.replace('1', '2'),
      }),
    )
  ).json();
  assertEquals(idle.events[0].actions, undefined);
  assertEquals(llm.requests[1].at(-1)!.content.includes('proposeFix'), false);
});
