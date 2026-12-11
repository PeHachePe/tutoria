import { TestBed } from '@angular/core/testing';

import type { Attempt } from '../attempt';
import { DataError } from '../data-error';
import {
  GENERAL_CONVERSATION_SHOWN,
  type GeneralTutorRequest,
  type TeacherTutorRequest,
  type TutorEvent,
  type TutorPreviewRequest,
  type TutorRequest,
} from '../tutor';
import { assignmentId, exerciseId } from './fixtures/exercises';
import { TEACHER_SCRIPTS } from './fixtures/teacher-script';
import { GENERAL_SCRIPTS, TUTOR_SCRIPTS } from './fixtures/tutor-script';
import {
  ADMIN_ID,
  DAW_CLASS_ID,
  DAW_GROUP_ID,
  DAW_STUDENT_IDS,
  DAW_WEB_GROUP_ID,
  TEACHER_ID,
} from './fixtures/users';
import { MockDb } from './mock-db';
import { MockNetwork } from './mock-network';
import { TUTOR_TYPING_MS, typingChunks } from '../tutor/typing';
import { MockTutorService } from './mock-tutor-service';
import {
  MAX_REPORT_COMMENT_LENGTH,
  MAX_REPORT_TURNS_BYTES,
  REPORT_TURNS,
  TUTOR_REPORTS_PER_DAY,
  type TutorReportDraft,
} from '../tutor-report';
import { reportedTurn } from '../tutor-report-testing';

const NOW = '2026-11-10T09:30:00.000Z';
const STUDENT = DAW_STUDENT_IDS[0];
const OTHER_STUDENT = DAW_STUDENT_IDS[1];

function attemptOf(userId: string, status: Attempt['status'] = 'in_progress'): Attempt {
  return {
    id: `attempt-${userId}`,
    exerciseId: exerciseId(3),
    userId,
    assignmentId: assignmentId(DAW_GROUP_ID, 3),
    number: 1,
    currentCode: '',
    finalCode: null,
    status,
    startedAt: NOW,
    finishedAt: null,
    updatedAt: NOW,
  };
}

const ATTEMPT = attemptOf(STUDENT);
const SUBMITTED: Attempt = { ...attemptOf(STUDENT, 'submitted'), id: 'attempt-submitted' };
const CODE = 'function sum(v) {\n  return 0;\n}';

function request(overrides: Partial<TutorRequest> = {}): TutorRequest {
  return {
    requestId: crypto.randomUUID(),
    attemptId: ATTEMPT.id,
    kind: 'hint',
    code: CODE,
    language: 'es',
    ...overrides,
  };
}

/** A teacher trying «Suma» as a student (4.3e), after a first hint. */
function preview(overrides: Partial<TutorPreviewRequest> = {}): TutorPreviewRequest {
  return {
    requestId: crypto.randomUUID(),
    kind: 'hint',
    code: CODE,
    language: 'es',
    preview: {
      exercise: {
        title: 'Suma',
        statement: 'Escribe `sum`.',
        topics: [],
        sourceLocale: 'es',
        translations: {},
        functionName: 'sum',
        parameters: ['values'],
        tests: [{ input: [[1, 2]], expectedOutput: 3, isHidden: false }],
      },
      status: 'in_progress',
      lastRun: null,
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
    },
    ...overrides,
  };
}

async function collect(events: AsyncIterable<TutorEvent>): Promise<TutorEvent[]> {
  const collected: TutorEvent[] = [];
  for await (const event of events) collected.push(event);
  return collected;
}

describe('MockTutorService', () => {
  let service: MockTutorService;
  let db: MockDb;

  function setUp(typingMs = 0) {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    TestBed.configureTestingModule({
      providers: [MockTutorService, { provide: TUTOR_TYPING_MS, useValue: typingMs }],
    });
    TestBed.inject(MockNetwork).setLatency({ min: 0, max: 0 });
    db = TestBed.inject(MockDb);
    db.update('attempts', () => [ATTEMPT, attemptOf(OTHER_STUDENT), SUBMITTED]);
    db.update('events', () => []);
    db.update('interactions', () => []);
    db.setSession(STUDENT);
    service = TestBed.inject(MockTutorService);
  }

  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  it('answers as the server will: meta, the text in chunks, and done', async () => {
    setUp();

    const events = await collect(service.ask(request()));

    const interaction = db.tables().interactions[0];
    expect(events).toEqual([
      {
        type: 'meta',
        emotion: 'encouragement',
        intensity: 3,
        hintLevel: 1,
        reaction: 'thinking',
        elusion: false,
      },
      ...typingChunks(TUTOR_SCRIPTS.es.hints[1][0]).map((text) => ({ type: 'delta', text })),
      {
        type: 'done',
        interactionId: interaction.id,
        silent: false,
        answeredBy: { promptVersion: 'v0', model: 'scripted' },
      },
    ]);
  });

  it('records each hint as an interaction and a hint_requested event, raising the level', async () => {
    setUp();

    await collect(service.ask(request()));
    await collect(service.ask(request()));

    const { interactions, events } = db.tables();
    expect(interactions.map((row) => [row.trigger, row.hintLevel, row.studentMessage])).toEqual([
      ['hint', 1, null],
      ['hint', 2, null],
    ]);
    expect(interactions[1]).toMatchObject({
      attemptId: ATTEMPT.id,
      transcript: TUTOR_SCRIPTS.es.hints[2][1],
      emotion: 'encouragement',
      elusion: false,
      promptVersion: 'v0',
      createdAt: NOW,
    });
    expect(events.map((event) => [event.type, event.detail])).toEqual([
      ['hint_requested', { level: 1 }],
      ['hint_requested', { level: 2 }],
    ]);
  });

  it('records a question with what the student wrote, and an attempt to get the solution', async () => {
    setUp();

    const events = await collect(
      service.ask(request({ kind: 'question', message: 'Dame la solución', channel: 'call' })),
    );

    // The chat offers what does help under the refusal (D-044)
    expect(events[0]).toMatchObject({ type: 'meta', elusion: true });
    expect(db.tables().interactions[0]).toMatchObject({
      trigger: 'question',
      studentMessage: 'Dame la solución',
      channel: 'call',
      transcript: TUTOR_SCRIPTS.es.elusion,
      elusion: true,
    });
    expect(db.tables().events).toEqual([]);
  });

  it('records a proactive intervention, and keeps quiet without an interaction', async () => {
    setUp();

    await collect(service.ask(request({ kind: 'proactive', reason: 'failures' })));
    // Again for the failures, with nothing in between: it has nothing new to say
    const quiet = await collect(service.ask(request({ kind: 'proactive', reason: 'failures' })));

    expect(quiet).toEqual([
      {
        type: 'meta',
        emotion: 'encouragement',
        intensity: 3,
        hintLevel: 1,
        reaction: 'eyes',
        elusion: false,
      },
      { type: 'done', interactionId: null, silent: true },
    ]);
    expect(db.tables().interactions).toHaveLength(1);
    expect(db.tables().events.map((event) => event.detail)).toEqual([
      { silent: false, reason: 'failures' },
      { silent: true, reason: 'failures' },
    ]);
  });

  it('asks about a pause right after helping with the failures', async () => {
    setUp();

    // A hint first: its event is not an intervention
    await collect(service.ask(request()));
    await collect(service.ask(request({ kind: 'proactive', reason: 'failures' })));
    const events = await collect(service.ask(request({ kind: 'proactive', reason: 'idle' })));

    expect(events[0]).toEqual(expect.objectContaining({ type: 'meta', reaction: 'sleepy' }));
    expect(events.at(-1)).toEqual(expect.objectContaining({ type: 'done', silent: false }));
  });

  it('celebrates an achievement with its reaction (2.7)', async () => {
    setUp();

    const events = await collect(
      service.ask(request({ kind: 'proactive', reason: 'achievement' })),
    );

    expect(events[0]).toEqual(
      expect.objectContaining({ type: 'meta', emotion: 'celebration', reaction: 'party' }),
    );
    expect(db.tables().events.map((event) => event.detail)).toEqual([
      { silent: false, reason: 'achievement' },
    ]);
  });

  it('turns down an intervention without its reason, and a reason without one', async () => {
    setUp();

    await expect(collect(service.ask(request({ kind: 'proactive' })))).rejects.toEqual(
      new DataError('invalid', 'An intervention needs its reason, and only one has it'),
    );
    await expect(collect(service.ask(request({ reason: 'idle' })))).rejects.toEqual(
      new DataError('invalid', 'An intervention needs its reason, and only one has it'),
    );
    expect(db.tables().events).toEqual([]);
  });

  it('turns down how a request arrived unless it is a question (7.4i1)', async () => {
    setUp();

    await expect(collect(service.ask(request({ channel: 'typed' })))).rejects.toEqual(
      new DataError('invalid', 'Only a question has a channel'),
    );
    expect(db.tables().interactions).toEqual([]);
  });

  it('writes a little at a time', async () => {
    setUp(40);
    vi.useFakeTimers();
    const iterator = service.ask(request())[Symbol.asyncIterator]();

    expect((await iterator.next()).value).toMatchObject({ type: 'meta' });
    const delta = iterator.next();
    await vi.advanceTimersByTimeAsync(40);

    expect((await delta).value).toMatchObject({ type: 'delta' });
  });

  it('hides the attempts of other students and does not help with a submitted one', async () => {
    setUp();

    await expect(
      collect(service.ask(request({ attemptId: attemptOf(OTHER_STUDENT).id }))),
    ).rejects.toEqual(new DataError('not_found'));
    await expect(collect(service.ask(request({ attemptId: SUBMITTED.id })))).rejects.toMatchObject({
      kind: 'invalid',
    });
  });

  it('does not help with an attempt its student no longer works on (D-063)', async () => {
    setUp();
    // Its block was hidden
    db.update('classBlocks', (blocks) => blocks.map((block) => ({ ...block, isHidden: true })));

    await expect(collect(service.ask(request()))).rejects.toEqual(
      new DataError('forbidden', 'The exercise is not open'),
    );
    expect(db.tables().interactions).toEqual([]);
  });

  it('needs the message of a question', async () => {
    setUp();

    await expect(
      collect(service.ask(request({ kind: 'question', message: '  ' }))),
    ).rejects.toMatchObject({
      kind: 'invalid',
    });
    expect(db.tables().interactions).toEqual([]);
  });

  it('asks for the data of the student first, keeping nothing, and answers with them (2.5e)', async () => {
    setUp();
    const asked = request({ kind: 'question', message: '¿Cuántos me quedan?' });

    expect(await collect(service.ask(asked))).toEqual([
      { type: 'query', calls: [{ name: 'getMyProgress', arguments: {} }] },
    ]);
    expect(db.tables().interactions).toEqual([]);

    const results = [
      {
        name: 'getMyProgress',
        arguments: {},
        result: {
          subjects: [{ subject: 'Programación básica' }],
          total: { pending: 2, submitted: 1, assigned: 3 },
        },
      },
    ];
    const events = await collect(service.ask({ ...asked, results }));
    // What it draws carries the data of its query, kept with the turn (7.4k4b)
    const actions = [
      {
        name: 'showData',
        arguments: { query: 'getMyProgress', as: 'progress' },
        data: results[0].result,
      },
      {
        name: 'suggestReplies',
        arguments: { replies: ['Ponme el siguiente', '¿Cuándo tengo que entregar?'] },
      },
    ];
    expect(events[0]).toEqual(
      expect.objectContaining({ type: 'meta', reaction: 'applause', actions }),
    );
    expect(db.tables().interactions).toHaveLength(1);
    expect(db.tables().interactions[0].actions).toEqual(actions);
  });

  it('answers with actions and keeps them with the interaction (2.5e)', async () => {
    setUp();

    const events = await collect(
      service.ask(request({ kind: 'question', message: 'Pon el modo oscuro' })),
    );

    const actions = [{ name: 'updateSettings', arguments: { theme: 'dark' } }];
    expect(events[0]).toEqual(expect.objectContaining({ type: 'meta', actions }));
    expect(db.tables().interactions[0].actions).toEqual(actions);
  });

  describe('the exam mode (7.4i2, D-150)', () => {
    /** The exam is in the other subject of the class: it switches off every tutor of its students. */
    function examIn(groupId = DAW_WEB_GROUP_ID) {
      db.update('groups', (rows) =>
        rows.map((row) => (row.id === groupId ? { ...row, examMode: true } : row)),
      );
    }

    it('lists the groups of the student in exam mode, with their class and subject', async () => {
      setUp();
      await expect(service.examGroups()).resolves.toEqual([]);

      examIn();

      const [group, ...others] = await service.examGroups();
      expect(others).toEqual([]);
      expect(group).toMatchObject({
        id: DAW_WEB_GROUP_ID,
        name: '1.º DAW A',
        label: null,
        schoolYear: expect.any(String),
        subject: { name: 'Desarrollo web en entorno cliente' },
      });
      db.setSession(TEACHER_ID);
      await expect(service.examGroups()).resolves.toEqual([]);
    });

    it('answers nothing in any exercise nor in the general conversation, and keeps nothing', async () => {
      setUp();
      examIn();

      await expect(collect(service.ask(request()))).rejects.toMatchObject({ kind: 'tutor_off' });
      await expect(
        collect(service.ask(request({ kind: 'proactive', reason: 'idle' }))),
      ).rejects.toMatchObject({ kind: 'tutor_off' });
      await expect(
        collect(service.converse({ requestId: 'r', message: 'Hola', language: 'es' })),
      ).rejects.toMatchObject({ kind: 'tutor_off' });
      expect(db.tables().interactions).toEqual([]);
      expect(db.tables().generalInteractions).toEqual({});
    });

    it('does not count a group of a closed class: nobody could switch it back on', async () => {
      setUp();
      examIn();
      db.update('classes', (rows) =>
        rows.map((row) => (row.id === DAW_CLASS_ID ? { ...row, schoolYear: '2020/21' } : row)),
      );

      await expect(service.examGroups()).resolves.toEqual([]);
      await expect(
        collect(service.converse({ requestId: 'r', message: 'Hola', language: 'es' })),
      ).resolves.not.toEqual([]);
    });

    it('tells when the groups change, also from another tab, until it stops', () => {
      setUp();
      const onChange = vi.fn();
      const stop = service.watchExamGroups(onChange);

      db.update('events', () => []);
      expect(onChange).not.toHaveBeenCalled();
      examIn();
      expect(onChange).toHaveBeenCalledOnce();

      stop();
      examIn(DAW_GROUP_ID);
      expect(onChange).toHaveBeenCalledOnce();
    });
  });

  describe('trying an exercise as a student (4.3e)', () => {
    it('answers a teacher from the turns of the try, and keeps nothing', async () => {
      setUp();
      db.setSession(TEACHER_ID);

      const events = await collect(service.tryOut(preview()));

      expect(events[0]).toEqual(expect.objectContaining({ type: 'meta', hintLevel: 2 }));
      expect(events.at(-1)).toEqual({
        type: 'done',
        interactionId: null,
        silent: false,
        answeredBy: { promptVersion: 'v0', model: 'scripted' },
      });
      expect(db.tables().interactions).toEqual([]);
      expect(db.tables().events).toEqual([]);
    });

    it('turns down a student and a question without its message', async () => {
      setUp();

      await expect(collect(service.tryOut(preview()))).rejects.toEqual(new DataError('forbidden'));
      db.setSession(TEACHER_ID);
      await expect(
        collect(service.tryOut(preview({ kind: 'question', message: ' ' }))),
      ).rejects.toEqual(new DataError('invalid', 'A question needs its message'));
    });

    it('does not step in on its own in a try (D-061)', async () => {
      setUp();
      db.setSession(TEACHER_ID);

      await expect(
        collect(service.tryOut(preview({ kind: 'proactive', reason: 'idle' }))),
      ).rejects.toEqual(new DataError('invalid', 'A try gets no interventions'));
    });
  });

  describe('the general conversation, outside an exercise (7.4k, D-139)', () => {
    function general(overrides: Partial<GeneralTutorRequest> = {}): GeneralTutorRequest {
      return { requestId: crypto.randomUUID(), message: 'Hola', language: 'es', ...overrides };
    }

    it('answers as the server will, and keeps each turn with its student, oldest first', async () => {
      setUp();

      const events = await collect(service.converse(general({ channel: 'dictated' })));
      await collect(service.converse(general({ message: '¿Y qué más?' })));

      const [first, second] = await service.conversation();
      expect(events[0]).toEqual(
        expect.objectContaining({ type: 'meta', hintLevel: 1, reaction: 'cheer' }),
      );
      expect(events.at(-1)).toEqual({
        type: 'done',
        interactionId: first.id,
        silent: false,
        answeredBy: { promptVersion: 'v0', model: 'scripted' },
      });
      expect(first).toEqual(
        expect.objectContaining({
          studentMessage: 'Hola',
          channel: 'dictated',
          transcript: GENERAL_SCRIPTS.es.answer,
          elusion: false,
          promptVersion: 'v0',
          createdAt: NOW,
        }),
      );
      expect(first).not.toHaveProperty('actions');
      expect(second).not.toHaveProperty('channel');
      // Nothing of an attempt: no interactions, no events
      expect(db.tables().interactions).toEqual([]);
      expect(db.tables().events).toEqual([]);
    });

    it('keeps the conversation of each student apart', async () => {
      setUp();
      await collect(service.converse(general()));

      db.setSession(OTHER_STUDENT);

      expect(await service.conversation()).toEqual([]);
    });

    it('asks for the data first, keeping nothing, and keeps the actions of its answer', async () => {
      setUp();

      expect(await collect(service.converse(general({ message: '¿Qué me queda?' })))).toEqual([
        { type: 'query', calls: [{ name: 'getMyProgress', arguments: {} }] },
      ]);
      expect(await service.conversation()).toEqual([]);

      await collect(service.converse(general({ message: 'Pon el modo oscuro' })));
      const [turn] = await service.conversation();
      expect(turn.actions).toEqual([{ name: 'updateSettings', arguments: { theme: 'dark' } }]);
    });

    it('shows the latest turns, and deletes only those of the student signed in (7.4k2)', async () => {
      setUp();
      for (let turn = 0; turn < GENERAL_CONVERSATION_SHOWN + 1; turn++) {
        await collect(service.converse(general({ message: `Hola ${turn}` })));
      }
      db.setSession(OTHER_STUDENT);
      await collect(service.converse(general()));

      await service.clearConversation();

      expect(await service.conversation()).toEqual([]);
      db.setSession(STUDENT);
      const kept = await service.conversation();
      expect(kept).toHaveLength(GENERAL_CONVERSATION_SHOWN);
      expect(kept[0].studentMessage).toBe('Hola 1');
    });

    it('gives the student the times of their turns of today, in both conversations (7.4k4)', async () => {
      setUp();
      const before = await service.requestTimes();
      await collect(service.converse(general()));
      await collect(service.ask(request()));
      db.setSession(OTHER_STUDENT);
      await collect(service.converse(general()));
      db.setSession(STUDENT);

      const times = await service.requestTimes();

      expect(times).toHaveLength(before.length + 2);
      expect(Date.now() - Date.parse(times.at(-1) ?? '')).toBeLessThan(60_000);
    });

    it('keeps nothing when the student keeps it only in this session, reading its turns (D-140)', async () => {
      setUp();

      const events = await collect(
        service.converse(
          general({ session: [{ studentMessage: 'Hola', transcript: '¡Hola!', elusion: false }] }),
        ),
      );

      expect(events.at(-1)).toEqual({
        type: 'done',
        interactionId: null,
        silent: false,
        answeredBy: { promptVersion: 'v0', model: 'scripted' },
      });
      expect(await service.conversation()).toEqual([]);
    });

    it('needs a message, and is only for the students', async () => {
      setUp();

      await expect(collect(service.converse(general({ message: ' ' })))).rejects.toEqual(
        new DataError('invalid', 'A question needs its message'),
      );
      db.setSession(TEACHER_ID);
      await expect(service.conversation()).rejects.toEqual(new DataError('forbidden'));
      await expect(collect(service.converse(general()))).rejects.toEqual(
        new DataError('forbidden'),
      );
    });
  });

  describe('the conversation of the teacher’s mascot (7.4o, D-174)', () => {
    function teacher(overrides: Partial<TeacherTutorRequest> = {}): TeacherTutorRequest {
      return {
        requestId: crypto.randomUUID(),
        message: '¿Quién necesita ayuda?',
        language: 'es',
        session: [],
        ...overrides,
      };
    }

    it('answers a teacher as the server will, and keeps nothing', async () => {
      setUp();
      db.setSession(TEACHER_ID);

      const asked = await collect(service.converseAsTeacher(teacher()));
      const answered = await collect(
        service.converseAsTeacher(teacher({ message: 'Asigna Suma al Tema 1', page: 'live' })),
      );

      expect(asked).toEqual([
        { type: 'query', calls: [{ name: 'getStuckStudents', arguments: {} }] },
      ]);
      expect(answered[0]).toEqual(
        expect.objectContaining({
          type: 'meta',
          actions: [{ name: 'openTeacherPage', arguments: { to: 'blocks' } }],
        }),
      );
      expect(answered.at(-1)).toEqual(
        expect.objectContaining({ type: 'done', interactionId: null }),
      );
      expect(
        answered.flatMap((event) => (event.type === 'delta' ? [event.text] : [])).join(''),
      ).toBe(TEACHER_SCRIPTS.es.assignElsewhere);
      expect(db.tables().interactions).toEqual([]);
    });

    it('is only for the teachers, never a student or the administration, and needs a message', async () => {
      setUp();

      await expect(collect(service.converseAsTeacher(teacher()))).rejects.toEqual(
        new DataError('forbidden'),
      );
      db.setSession(ADMIN_ID);
      await expect(collect(service.converseAsTeacher(teacher()))).rejects.toEqual(
        new DataError('forbidden'),
      );
      db.setSession(TEACHER_ID);
      await expect(collect(service.converseAsTeacher(teacher({ message: ' ' })))).rejects.toEqual(
        new DataError('invalid', 'A question needs its message'),
      );
    });
  });

  describe('«Informar de un problema» (7.4k5)', () => {
    function draft(overrides: Partial<TutorReportDraft> = {}): TutorReportDraft {
      return {
        conversation: 'exercise',
        attemptId: ATTEMPT.id,
        comment: '  Me dio la solución  ',
        turns: [reportedTurn()],
        language: 'es',
        appVersion: '0.9.0',
        browser: 'Firefox',
        ...overrides,
      };
    }

    it('keeps the report of the student, with the time of the server and the comment trimmed', async () => {
      setUp();

      await service.report(draft());
      await service.report(draft({ conversation: 'general', attemptId: undefined, comment: ' ' }));

      const [exercise, general] = db.tables().tutorReports;
      expect(exercise).toMatchObject({
        userId: STUDENT,
        conversation: 'exercise',
        attemptId: ATTEMPT.id,
        comment: 'Me dio la solución',
        createdAt: NOW,
        reviewedAt: null,
      });
      expect(general).not.toHaveProperty('comment');
    });

    it('turns down an attempt of another student, and what the table would not take', async () => {
      setUp();

      await expect(
        service.report(draft({ attemptId: attemptOf(OTHER_STUDENT).id })),
      ).rejects.toEqual(new DataError('not_found'));
      await expect(service.report(draft({ turns: [] }))).rejects.toEqual(
        new DataError('invalid', 'A report carries between one and ten turns'),
      );
      await expect(
        service.report(
          draft({ turns: Array.from({ length: REPORT_TURNS + 1 }, () => reportedTurn()) }),
        ),
      ).rejects.toEqual(new DataError('invalid', 'A report carries between one and ten turns'));
      await expect(
        service.report(
          draft({ turns: [reportedTurn({ answer: 'x'.repeat(MAX_REPORT_TURNS_BYTES) })] }),
        ),
      ).rejects.toEqual(new DataError('invalid', 'The turns are too long'));
      await expect(
        service.report(draft({ comment: 'x'.repeat(MAX_REPORT_COMMENT_LENGTH + 1) })),
      ).rejects.toEqual(new DataError('invalid', 'The comment is too long'));
      expect(db.tables().tutorReports).toEqual([]);
    });

    it('takes a few a day, and those of other days do not count', async () => {
      setUp();
      for (let sent = 0; sent < TUTOR_REPORTS_PER_DAY; sent++) await service.report(draft());

      await expect(service.report(draft())).rejects.toEqual(
        new DataError('rate_limited', 'Too many reports today'),
      );
      db.setSession(OTHER_STUDENT);
      await service.report(draft({ conversation: 'general', attemptId: undefined }));

      db.setSession(STUDENT);
      vi.setSystemTime(Date.parse(NOW) + 25 * 60 * 60 * 1000);
      await service.report(draft());
      expect(db.tables().tutorReports).toHaveLength(TUTOR_REPORTS_PER_DAY + 2);
    });

    it('is only for the students: a teacher trying an exercise sends none', async () => {
      setUp();
      db.setSession(TEACHER_ID);

      await expect(
        service.report(draft({ conversation: 'general', attemptId: undefined })),
      ).rejects.toEqual(new DataError('forbidden'));
    });
  });
});
