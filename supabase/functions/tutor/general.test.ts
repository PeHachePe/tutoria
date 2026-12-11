import { assertEquals, assertStringIncludes } from '@std/assert';

import type { ModelEndpoint, ProviderSetting } from '../_shared/provider-setting.ts';
import type { StaffRequests } from '../_shared/staff-requests.ts';
import type { StudentRequestKind, StudentRequests } from '../_shared/student-requests.ts';
import type { CodeSandbox } from '../_shared/code-sandbox.ts';
import { type ChatMessage, type LlmProvider, ProviderError } from '../_shared/llm-provider.ts';
import { TUTOR_OFF_HEADER, type ToolRequest } from '../../../src/app/data/tutor/tutor-contract.ts';
import type {
  AnswerStore,
  GeneralAccount,
  GeneralRecordOutcome,
  GeneralStore,
  GeneralTurn,
  NewGeneralAnswer,
  RecordedGeneralAnswer,
} from './answer-store.ts';
import { GENERAL_DEFAULT_ANSWERS } from './general.ts';
import { GENERAL_PROMPT_VERSION } from './general-prompt.ts';
import { GENERAL_ANSWER_FORMAT } from './model-answer.ts';
import {
  createTutorHandler,
  MAX_MESSAGE_LENGTH,
  TUTOR_CALLS_PER_DAY,
  TUTOR_CALLS_PER_MINUTE,
} from './tutor.ts';

// The general conversation of the mascot in the function `tutor` (7.4k2, D-138, D-140)

const REQUEST_ID = 'b0000000-0000-4000-8000-000000000001';
const FLASH: ModelEndpoint = {
  baseUrl: 'https://llm.test/v1',
  model: 'flash',
  keySecret: 'AI_API_KEY',
  responseFormat: 'json_schema',
};

const ANSWER = JSON.stringify({
  message: 'Te quedan tres ejercicios.',
  emotion: 'joy',
  intensity: 2,
  reaction: 'cheer',
  elusion: false,
});

const TURN: GeneralTurn = {
  studentMessage: '¿Cómo era un for?',
  transcript: 'Así se escribe.',
  emotion: 'joy',
  intensity: 2,
  elusion: true,
  actions: [{ name: 'navigate', arguments: { to: 'catalog' } }],
};

/** The tutor of the exercise, which these tests never reach: no request carries an attempt. */
class ExerciseStore implements AnswerStore {
  /** The queries each request waits for, by request and user. */
  readonly waiting = new Map<string, readonly ToolRequest[]>();
  setting: ProviderSetting | null = { models: [FLASH] };
  /** Whether a group of the student is in exam mode (D-150): none, unless a test says so. */
  exam = false;

  userOf(token: string) {
    return Promise.resolve(token === 'token-lucia' ? 'lucia' : null);
  }
  inExamMode(userId: string) {
    return Promise.resolve(this.exam && userId === 'lucia');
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

/** The general conversation in memory: Lucía is an active student. */
class FakeGeneral implements GeneralStore {
  account: GeneralAccount | null = { role: 'student', active: true };
  turns: GeneralTurn[] = [];
  answers: RecordedGeneralAnswer[] = [];
  outcome: GeneralRecordOutcome | null = null;
  readonly recorded: NewGeneralAnswer[] = [];
  readonly limits: number[] = [];

  accountOf() {
    return Promise.resolve(this.account);
  }
  recentTurns(_userId: string, limit: number) {
    this.limits.push(limit);
    return Promise.resolve(this.turns);
  }
  findGeneralAnswer(requestId: string) {
    return Promise.resolve(this.answers.find((answer) => answer.id === `g-${requestId}`) ?? null);
  }
  recordGeneralAnswer(answer: NewGeneralAnswer): Promise<GeneralRecordOutcome> {
    this.recorded.push(answer);
    return Promise.resolve(this.outcome ?? { status: 'recorded', interactionId: 'g-new' });
  }
}

class FakeStudents implements StudentRequests {
  wait = 0;
  readonly claims: [string, StudentRequestKind, number, number | undefined][] = [];
  claim(userId: string, kind: StudentRequestKind, perMinute: number, perDay?: number) {
    this.claims.push([userId, kind, perMinute, perDay]);
    return Promise.resolve(this.wait);
  }
}

const NO_STAFF: StaffRequests = { claim: () => Promise.reject(new Error('Not a preview')) };
const NO_SANDBOX: CodeSandbox = { run: () => Promise.reject(new Error('No code to run')) };

class FakeProvider implements LlmProvider {
  readonly model = 'flash';
  readonly requests: ChatMessage[][] = [];
  readonly formats: unknown[] = [];
  constructor(private readonly answers: (string | Error)[]) {}
  complete(messages: readonly ChatMessage[], format: unknown) {
    this.requests.push([...messages]);
    this.formats.push(format);
    const answer = this.answers.shift() ?? ANSWER;
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  }
}

function setup(answers: (string | Error)[] = [ANSWER]) {
  const store = new ExerciseStore();
  const general = new FakeGeneral();
  const students = new FakeStudents();
  const llm = new FakeProvider(answers);
  const handle = createTutorHandler({
    store,
    general,
    students,
    staff: NO_STAFF,
    providerFor: () => llm,
    sandbox: NO_SANDBOX,
  });
  return { store, general, students, llm, handle };
}

function post(body: Record<string, unknown> = {}, token = 'token-lucia'): Request {
  return new Request('http://functions.test/tutor', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      requestId: REQUEST_ID,
      message: '¿Qué me queda por hacer?',
      language: 'es',
      ...body,
    }),
  });
}

function allText(messages: readonly ChatMessage[]): string {
  return messages.map((message) => message.content).join('\n');
}

Deno.test(
  'a question without an attempt is the general conversation, answered and kept',
  async () => {
    const { handle, general, students, llm } = setup();
    general.turns = [TURN];

    const response = await handle(post({ channel: 'dictated' }));

    assertEquals(response.status, 200);
    assertEquals(await response.json(), {
      events: [
        {
          type: 'meta',
          emotion: 'joy',
          intensity: 2,
          hintLevel: 1,
          reaction: 'cheer',
          elusion: false,
        },
        { type: 'delta', text: 'Te quedan tres ejercicios.' },
        {
          type: 'done',
          interactionId: 'g-new',
          silent: false,
          answeredBy: { promptVersion: GENERAL_PROMPT_VERSION, model: 'flash' },
        },
      ],
    });
    // The same counter and limits as the tutor of the exercise (D-138)
    assertEquals(students.claims, [
      ['lucia', 'tutor', TUTOR_CALLS_PER_MINUTE, TUTOR_CALLS_PER_DAY],
    ]);
    assertEquals(general.limits, [10]);
    assertEquals(general.recorded, [
      {
        userId: 'lucia',
        requestId: REQUEST_ID,
        studentMessage: '¿Qué me queda por hacer?',
        channel: 'dictated',
        answer: {
          message: 'Te quedan tres ejercicios.',
          emotion: 'joy',
          intensity: 2,
          reaction: 'cheer',
          elusion: false,
        },
        promptVersion: GENERAL_PROMPT_VERSION,
        model: 'flash',
        rejected: 0,
      },
    ]);
    // Its own prompt and format: no statement, no code, no hints; the kept turns as turns of the chat
    const [messages] = llm.requests;
    assertStringIncludes(messages[0].content, 'Aquí no hay ningún ejercicio abierto');
    assertEquals(messages[0].content.includes('Nivel 1'), false);
    assertEquals(messages[1], {
      role: 'user',
      content: 'Pregunta del alumno:\n<mensaje_alumno>\n¿Cómo era un for?\n</mensaje_alumno>',
    });
    assertEquals(JSON.parse(messages[2].content), {
      message: 'Así se escribe.',
      emotion: 'joy',
      intensity: 2,
      elusion: true,
      actions: { navigate: { to: 'catalog' } },
    });
    assertStringIncludes(messages[3].content, '<mensaje_alumno>\n¿Qué me queda por hacer?');
    assertEquals(llm.formats, [GENERAL_ANSWER_FORMAT]);
  },
);

Deno.test('only an active student has the general conversation', async () => {
  const { handle, general, llm } = setup();
  general.account = { role: 'admin', active: true };
  assertEquals((await handle(post())).status, 403);
  general.account = { role: 'student', active: false };
  const disabled = await handle(post());
  assertEquals(disabled.status, 403);
  assertStringIncludes(await disabled.text(), 'disabled');
  general.account = null;
  assertEquals((await handle(post())).status, 403);
  assertEquals((await handle(post({}, 'token-nobody'))).status, 401);
  assertEquals(llm.requests.length, 0);
});

Deno.test('in an exam the mascot is off too, and says why (D-137, D-150)', async () => {
  const { handle, store, general, students, llm } = setup();
  store.exam = true;

  const response = await handle(post());

  assertEquals(response.status, 403);
  assertEquals(response.headers.get(TUTOR_OFF_HEADER), 'exam');
  assertEquals(students.claims.length, 0);
  assertEquals(llm.requests.length, 0);
  assertEquals(general.recorded, []);
});

Deno.test('a general question needs its message, and nothing of an exercise', async () => {
  const { handle, llm } = setup();
  for (const body of [
    { message: '   ' },
    { message: 'x'.repeat(MAX_MESSAGE_LENGTH + 1) },
    { code: 'function f() {}' },
    { kind: 'hint' },
    { preview: undefined, exercise: 'e1' },
    { language: 'fr' },
    { requestId: 'not-a-uuid' },
    { page: 'exercise' },
    { session: [{ studentMessage: 'Hola', transcript: 'Hola', elusion: false, emotion: 'joy' }] },
    {
      session: Array.from({ length: 11 }, () => ({
        studentMessage: 'a',
        transcript: 'b',
        elusion: false,
      })),
    },
  ]) {
    assertEquals((await handle(post(body))).status, 400, JSON.stringify(body).slice(0, 80));
  }
  assertEquals(llm.requests.length, 0);
});

Deno.test('a question over the limit waits, as in an exercise', async () => {
  const { handle, students, llm } = setup();
  students.wait = 12;
  const response = await handle(post());
  assertEquals(response.status, 429);
  assertEquals(response.headers.get('Retry-After'), '12');
  assertEquals(llm.requests.length, 0);
});

Deno.test(
  'a retry gets the answer kept, and a request of another student is not given',
  async () => {
    const { handle, general, students, llm } = setup();
    general.answers = [
      {
        id: `g-${REQUEST_ID}`,
        userId: 'lucia',
        emotion: 'surprise',
        intensity: 3,
        transcript: '¡Eso tendrás que descubrirlo tú!',
        elusion: true,
        actions: [],
        // Kept with an earlier version: the retry says the one that answered, not the current one
        answeredBy: { promptVersion: 'general-v0', model: 'old-model' },
      },
    ];
    const replayed = await handle(post());
    assertEquals((await replayed.json()).events, [
      { type: 'meta', emotion: 'surprise', intensity: 3, hintLevel: 1, elusion: true },
      { type: 'delta', text: '¡Eso tendrás que descubrirlo tú!' },
      {
        type: 'done',
        interactionId: `g-${REQUEST_ID}`,
        silent: false,
        answeredBy: { promptVersion: 'general-v0', model: 'old-model' },
      },
    ]);
    general.answers = [{ ...general.answers[0], userId: 'hugo' }];
    assertEquals((await handle(post())).status, 400);
    assertEquals(students.claims.length, 0);
    assertEquals(llm.requests.length, 0);
  },
);

Deno.test('the same request kept twice at once gives back the answer kept first', async () => {
  const { handle, general } = setup();
  general.outcome = { status: 'duplicate' };
  const kept: RecordedGeneralAnswer = {
    id: `g-${REQUEST_ID}`,
    userId: 'lucia',
    emotion: 'joy',
    intensity: 2,
    transcript: 'La primera respuesta.',
    elusion: false,
    actions: [],
    answeredBy: { promptVersion: GENERAL_PROMPT_VERSION, model: 'gemini-test' },
  };
  general.recordGeneralAnswer = (answer) => {
    general.recorded.push(answer);
    general.answers = [kept];
    return Promise.resolve({ status: 'duplicate' });
  };
  const response = await handle(post());
  assertEquals((await response.json()).events[1], { type: 'delta', text: 'La primera respuesta.' });

  general.recordGeneralAnswer = () => Promise.resolve({ status: 'duplicate' });
  general.answers = [];
  assertEquals(
    (await handle(post({ requestId: 'b0000000-0000-4000-8000-000000000002' }))).status,
    500,
  );
});

Deno.test(
  'a question that needs data asks for those of the area, and answers with them',
  async () => {
    const { handle, store, students, llm, general } = setup([
      JSON.stringify({
        message: '',
        emotion: 'joy',
        intensity: 1,
        query: { getMyProgress: {}, highlightLines: { lines: [] } },
      }),
      ANSWER,
    ]);
    const first = await handle(post());
    assertEquals((await first.json()).events, [
      { type: 'query', calls: [{ name: 'getMyProgress', arguments: {} }] },
    ]);
    assertEquals(general.recorded.length, 0);

    const results = [{ name: 'getMyProgress', arguments: {}, result: { pending: 3 } }];
    const second = await handle(post({ results }));
    assertEquals((await second.json()).events[1], {
      type: 'delta',
      text: 'Te quedan tres ejercicios.',
    });
    // The data come back in the same turn: counted once
    assertEquals(students.claims.length, 1);
    assertStringIncludes(
      allText(llm.requests[1]),
      '<resultado_consulta>\ngetMyProgress: {"pending":3}',
    );
    assertEquals(store.waiting.size, 0);

    // Data it did not ask for, or of what is no query of the area, are turned down
    assertEquals((await handle(post({ results }))).status, 400);
    const marks = [{ name: 'highlightLines', arguments: { lines: [] }, result: {} }];
    assertEquals((await handle(post({ results: marks }))).status, 400);
  },
);

Deno.test('kept only in this session: the turns come as data and nothing is kept', async () => {
  const { handle, general, llm } = setup([
    JSON.stringify({
      message: 'Eso lo descubres tú en el ejercicio.',
      emotion: 'surprise',
      intensity: 3,
      reaction: 'laugh',
      elusion: true,
    }),
  ]);
  general.turns = [TURN];
  const response = await handle(
    post({
      message: 'Dame la solución',
      session: [
        { studentMessage: 'Hola', transcript: '¡Hola!', elusion: false },
        { studentMessage: 'Dame el código', transcript: 'No.', elusion: true },
      ],
    }),
  );
  const { events } = await response.json();
  // The joke is the next one of the session, whatever the model chose (2.5)
  assertEquals(events[0], {
    type: 'meta',
    emotion: 'surprise',
    intensity: 3,
    hintLevel: 1,
    reaction: 'secret',
    elusion: true,
  });
  assertEquals(events[2], {
    type: 'done',
    interactionId: null,
    silent: false,
    answeredBy: { promptVersion: GENERAL_PROMPT_VERSION, model: 'flash' },
  });
  assertEquals(general.recorded.length, 0);
  assertEquals(general.limits.length, 0);
  const [messages] = llm.requests;
  // Never as turns of the chat: the app sent them, so they are data
  assertEquals(messages.length, 2);
  assertStringIncludes(
    messages[1].content,
    '<conversacion_sesion>\nAlumno: Hola\nMascota: ¡Hola!\n\nAlumno: Dame el código\nMascota: No.\n</conversacion_sesion>',
  );
});

Deno.test(
  'the answer with code is asked again once, then the default one of the mascot',
  async () => {
    const code = JSON.stringify({
      message: 'Toma:\n```js\nfunction sum(v) { return 0; }\n```',
      emotion: 'joy',
      intensity: 2,
      elusion: true,
    });
    const { handle, general, llm } = setup([code, code]);
    const response = await handle(post({ language: 'ca' }));
    const { events } = await response.json();
    assertEquals(events[1], { type: 'delta', text: GENERAL_DEFAULT_ANSWERS.ca });
    assertEquals(general.recorded[0].rejected, 2);
    // The elusion stays recorded under the default answer
    assertEquals(general.recorded[0].answer.elusion, true);
    assertStringIncludes(llm.requests[1].at(-1)?.content ?? '', 'REGLA ABSOLUTA');
    assertEquals(llm.requests[1].at(-1)?.content.includes('skeleton'), false);
  },
);

Deno.test('the actions of an exercise are dropped, those of the area kept', async () => {
  const { handle } = setup([
    JSON.stringify({
      message: 'Hecho.',
      emotion: 'joy',
      intensity: 2,
      elusion: false,
      actions: { runTests: {}, updateSettings: { theme: 'dark' } },
    }),
  ]);
  const { events } = await (await handle(post({ message: 'Pon el modo oscuro' }))).json();
  assertEquals(events[0].actions, [{ name: 'updateSettings', arguments: { theme: 'dark' } }]);
});

Deno.test('without a provider or with it down, the general conversation says so', async () => {
  const { handle, store } = setup([new ProviderError('down')]);
  assertEquals((await handle(post())).status, 503);
  store.setting = null;
  assertEquals((await handle(post())).status, 503);
});

Deno.test('the page the student is on reaches the prompt (7.4k2, D-143)', async () => {
  const { handle, llm } = setup();
  await handle(post({ message: '¿Qué me queda?', page: 'catalog' }));
  const [messages] = llm.requests;
  assertStringIncludes(messages.at(-1)?.content ?? '', 'El alumno está ahora en el catálogo');
});
