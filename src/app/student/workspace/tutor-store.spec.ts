import { computed, DestroyRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import type { Attempt, AttemptHistory, StoredAttemptStatus } from '../../data/attempt';
import { AttemptService } from '../../data/attempt-service';
import { DataError } from '../../data/data-error';
import { testEvents } from '../../data/process-event-testing';
import type {
  AnsweredBy,
  GeneralInteraction,
  HintLevel,
  TutorEvent,
  TutorInteraction,
  TutorRequest,
} from '../../data/tutor';
import { TutorService } from '../../data/tutor-service';
import { appTool, ToolError, ToolRegistry } from '../../core/tools/app-tool';
import { TEACHER_TOOL } from '../../data/tutor/teacher-tools';
import { TUTOR_TOOL } from '../../data/tutor/tutor-tools';
import { EXAM_MODE } from '../exam-mode/exam-mode';
import { MASCOT_AREA, type MascotArea } from '../../mascot/mascot-area';
import { SessionConversation } from '../../mascot/session-conversation';
import {
  provideStudentMascotArea,
  STUDENT_MASCOT_STORAGE,
} from '../floating-tutor/student-mascot-area';
import { SettingsStore } from '../settings/settings-store';
import { AttemptStore } from './attempt-store';
import { HINT_WAIT_MS } from './tutor/hint-wait';
import { TutorStore, waitsForStudent } from './tutor-store';

function attemptOf(id: string, status: StoredAttemptStatus = 'in_progress'): Attempt {
  return {
    id,
    exerciseId: `exercise-${id}`,
    userId: 'student-1',
    assignmentId: null,
    number: 1,
    currentCode: 'function sum(v) {}',
    finalCode: null,
    status,
    startedAt: '2026-11-09T10:00:00.000Z',
    finishedAt: null,
    updatedAt: '2026-11-09T10:00:00.000Z',
  };
}

function interactionOf(
  attemptId: string,
  trigger: TutorInteraction['trigger'],
  hintLevel: HintLevel,
  transcript: string,
): TutorInteraction {
  return {
    id: `${attemptId}-${transcript}`,
    attemptId,
    trigger,
    hintLevel,
    studentMessage: trigger === 'question' ? '¿Qué hago?' : null,
    transcript,
    emotion: 'encouragement',
    intensity: 1,
    elusion: false,
    promptVersion: 'v0',
    createdAt: '2026-11-09T10:05:00.000Z',
  };
}

function historyOf(attempt: Attempt, interactions: TutorInteraction[] = []): AttemptHistory {
  return { attempt, events: [], interactions };
}

/** A promise the test resolves when it wants, to control the order of the answers. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

/** An answer as the tutor sends it: meta, the text in chunks and done. */
async function* answer(
  text: string[],
  hintLevel: HintLevel = 1,
  {
    silent = false,
    waitFor,
    answeredBy,
  }: { silent?: boolean; waitFor?: Promise<void>; answeredBy?: AnsweredBy } = {},
): AsyncGenerator<TutorEvent> {
  yield { type: 'meta', emotion: 'joy', intensity: 1, hintLevel };
  await waitFor;
  for (const chunk of text) yield { type: 'delta', text: chunk };
  yield {
    type: 'done',
    interactionId: silent ? null : 'interaction-1',
    silent,
    ...(answeredBy ? { answeredBy } : {}),
  };
}

/** An answer that fails before its first event. */
function failing(error: unknown): AsyncIterable<TutorEvent> {
  return { [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(error) }) };
}

describe('TutorStore', () => {
  let attempt: ReturnType<typeof signal<Attempt | undefined>>;
  const codeTooLong = signal(false);
  let history: ReturnType<typeof vi.fn<AttemptService['history']>>;
  let ask: ReturnType<typeof vi.fn<TutorService['ask']>>;
  let rateAnswer: ReturnType<typeof vi.fn<AttemptService['rateAnswer']>>;
  let store: TutorStore;

  beforeEach(() => {
    attempt = signal<Attempt | undefined>(attemptOf('a1'));
    codeTooLong.set(false);
    history = vi.fn<AttemptService['history']>((id) =>
      Promise.resolve(historyOf(attemptOf(id), [])),
    );
    ask = vi.fn<TutorService['ask']>(() => answer(['Hola, ', '¿qué tal?']));
    rateAnswer = vi.fn<AttemptService['rateAnswer']>(() => Promise.resolve());
    TestBed.configureTestingModule({
      providers: [
        TutorStore,
        {
          provide: AttemptStore,
          useValue: {
            attempt,
            readonly: computed(() => attempt()?.status === 'submitted'),
            codeTooLong,
          },
        },
        { provide: AttemptService, useValue: { history, rateAnswer } },
        { provide: TutorService, useValue: { ask } },
      ],
    });
    store = TestBed.inject(TutorStore);
  });

  /** Lets the resource of the conversation load for the current attempt. */
  async function loaded(): Promise<void> {
    await vi.waitFor(() => {
      TestBed.tick();
      expect(history).toHaveBeenLastCalledWith(attempt()?.id);
      expect(store.loading()).toBe(false);
    });
  }

  it('loads the conversation of the attempt, with the level it reached', async () => {
    history.mockResolvedValue(
      historyOf(attemptOf('a1'), [
        interactionOf('a1', 'hint', 1, 'Pista uno'),
        { ...interactionOf('a1', 'question', 1, 'Respuesta'), channel: 'dictated' },
        interactionOf('a1', 'hint', 2, 'Pista dos'),
      ]),
    );

    await loaded();

    expect(history).toHaveBeenCalledWith('a1');
    expect(store.turns().map((turn) => [turn.trigger, turn.answer, turn.status])).toEqual([
      ['hint', 'Pista uno', 'done'],
      ['question', 'Respuesta', 'done'],
      ['hint', 'Pista dos', 'done'],
    ]);
    expect(store.turns()[1].studentMessage).toBe('¿Qué hago?');
    expect(store.turns()[1].channel).toBe('dictated');
    expect(store.hintLevel()).toBe(2);
    expect(store.nextHintLevel()).toBe(3);
    expect(store.canAsk()).toBe(true);
    // The past is not read aloud again, nor counted as new
    expect(store.announcement()).toBe('');
    expect(store.latestAnswerId()).toBeNull();
    expect(store.reaction()).toBeNull();
  });

  it('makes the student wait after a hint, counted from when it was asked (7.4n1)', async () => {
    await loaded();
    expect(store.hintWaitEnd()).toBeNull();

    const before = Date.now();
    await store.requestHint();
    const end = store.hintWaitEnd();
    expect(end).toBeGreaterThanOrEqual(before + HINT_WAIT_MS);
    expect(end).toBeLessThanOrEqual(Date.now() + HINT_WAIT_MS);

    // A question is not a hint: the wait is still the one of the hint
    await store.ask('¿Y ahora?', 'typed');
    expect(store.hintWaitEnd()).toBe(end);
  });

  it('starts without hints, and stays at the most concrete level', async () => {
    await loaded();
    expect(store.hintLevel()).toBe(0);
    expect(store.nextHintLevel()).toBe(1);

    history.mockResolvedValue(
      historyOf(
        attemptOf('a2'),
        [1, 2, 3].map((level) => interactionOf('a2', 'hint', level as HintLevel, `P${level}`)),
      ),
    );
    attempt.set(attemptOf('a2'));
    await loaded();

    expect(store.hintLevel()).toBe(3);
    expect(store.nextHintLevel()).toBe(3);
  });

  it('asks a question with the current code and the language, and writes the answer as it arrives', async () => {
    await loaded();

    expect(await store.ask('  ¿Por dónde empiezo?  ', 'dictated')).toBe(true);

    const request: TutorRequest = {
      requestId: store.turns()[0].id,
      attemptId: 'a1',
      kind: 'question',
      message: '¿Por dónde empiezo?',
      channel: 'dictated',
      code: 'function sum(v) {}',
      language: 'es',
    };
    expect(ask).toHaveBeenCalledWith(request);
    expect(store.turns()).toEqual([
      {
        id: expect.any(String),
        // The id the server kept it under, which «¿Te ha ayudado?» rates (7.4i4)
        interactionId: 'interaction-1',
        trigger: 'question',
        studentMessage: '¿Por dónde empiezo?',
        channel: 'dictated',
        answer: 'Hola, ¿qué tal?',
        hintLevel: 1,
        emotion: 'joy',
        intensity: 1,
        reaction: 'hearts',
        elusion: false,
        createdAt: expect.any(String),
        status: 'done',
        fresh: true,
        actions: [],
        queried: [],
      },
    ]);
    expect(store.announcement()).toBe('Hola, ¿qué tal?');
    expect(store.latestAnswerId()).toBe(store.turns()[0].id);
  });

  it('knows what answered each turn, for «Informar de un problema» (7.4k5)', async () => {
    ask.mockImplementationOnce(() =>
      answer(['Mira el bucle.'], 1, { answeredBy: { promptVersion: 'v10', model: 'flash' } }),
    );
    await loaded();

    await store.ask('¿Por dónde empiezo?', 'typed');
    await store.ask('¿Y ahora?', 'typed');

    expect(store.turns().map((turn) => turn.answeredBy)).toEqual([
      { promptVersion: 'v10', model: 'flash' },
      undefined,
    ]);
  });

  it('remembers the last answer the student had in sight, so it is not new again (7.4k3)', async () => {
    await loaded();
    expect(store.seenAnswerId()).toBeNull();
    // Nothing to see yet
    store.markAnswersSeen();
    expect(store.seenAnswerId()).toBeNull();

    await store.ask('¿Por dónde empiezo?', 'typed');
    expect(store.seenAnswerId()).toBeNull();

    store.markAnswersSeen();
    expect(store.seenAnswerId()).toBe(store.latestAnswerId());
  });

  it('reacts with each new answer once it is complete, as the tutor chose', async () => {
    await loaded();
    const rest = deferred<void>();
    ask.mockImplementationOnce(async function* () {
      yield {
        type: 'meta',
        emotion: 'celebration',
        intensity: 3,
        hintLevel: 1,
        reaction: 'fire',
      };
      await rest.promise;
      yield { type: 'delta', text: '¡Bien!' };
    });

    const asking = store.ask('¿Está bien?', 'typed');
    await vi.waitFor(() => expect(store.turns()[0]?.reaction).toBe('fire'));
    expect(store.reaction()).toBeNull();

    rest.resolve();
    await asking;
    const [turn] = store.turns();
    expect(store.reaction()).toEqual({ id: turn.id, kind: 'fire', intensity: 3 });
  });

  it('knows the reaction of the answer still arriving, so its emoji can load ahead', async () => {
    await loaded();
    const rest = deferred<void>();
    ask.mockImplementationOnce(async function* () {
      yield { type: 'meta', emotion: 'joy', intensity: 2, hintLevel: 1, reaction: 'rocket' };
      await rest.promise;
      yield { type: 'delta', text: '¡Despega!' };
    });
    expect(store.upcomingReaction()).toBeNull();

    const asking = store.ask('¿Y ahora?', 'typed');
    await vi.waitFor(() => expect(store.turns()[0]?.reaction).toBe('rocket'));
    expect(store.upcomingReaction()).toEqual({
      id: store.turns()[0].id,
      kind: 'rocket',
      intensity: 2,
    });

    rest.resolve();
    await asking;
    expect(store.upcomingReaction()).toBeNull();
  });

  it('offers help under a complete answer that turned down a request for the solution', async () => {
    await loaded();
    const rest = deferred<void>();
    ask.mockImplementationOnce(async function* () {
      yield { type: 'meta', emotion: 'surprise', intensity: 2, hintLevel: 1, elusion: true };
      await rest.promise;
      yield { type: 'delta', text: '¿Qué crees que hace falta?' };
    });

    const asking = store.ask('Dame la solución', 'typed');
    await vi.waitFor(() => expect(store.turns()[0]?.elusion).toBe(true));
    // Not while the answer is still arriving
    expect(store.offersHelp()).toBe(false);

    rest.resolve();
    await asking;
    expect(store.offersHelp()).toBe(true);

    // The next answer, an ordinary one, takes the offer away
    await store.ask('Vale, ¿por dónde empiezo?', 'typed');
    expect(store.turns().at(-1)?.elusion).toBe(false);
    expect(store.offersHelp()).toBe(false);
  });

  it('offers help after a past refusal, but not in a submitted attempt', async () => {
    const refusal = { ...interactionOf('a1', 'question', 1, 'No te la doy'), elusion: true };
    history.mockResolvedValue(historyOf(attemptOf('a1'), [refusal]));
    await loaded();
    expect(store.offersHelp()).toBe(true);

    attempt.set(attemptOf('a1', 'submitted'));
    expect(store.offersHelp()).toBe(false);
  });

  it('reacts as its emotion when the tutor chose no reaction', async () => {
    await loaded();

    await store.ask('¿Y ahora?', 'typed');

    expect(store.reaction()).toEqual({ id: store.turns()[0].id, kind: 'hearts', intensity: 1 });
  });

  it('keeps the same reaction while the conversation goes on, so it plays once', async () => {
    await loaded();
    await store.ask('Primera', 'typed');
    const first = store.reaction();
    const rest = deferred<void>();
    ask.mockImplementationOnce(() => answer(['Segunda'], 1, { waitFor: rest.promise }));

    const asking = store.ask('Segunda', 'typed');
    await vi.waitFor(() => expect(store.answering()).toBe(true));

    expect(store.reaction()).toBe(first);
    rest.resolve();
    await asking;
  });

  it('does not react to an answer that failed', async () => {
    await loaded();
    ask.mockImplementationOnce(() => failing(new DataError('network')));

    expect(await store.ask('¿Qué falla?', 'typed')).toBe(false);

    expect(store.reaction()).toBeNull();
    expect(store.latestAnswerId()).toBeNull();
  });

  it('ignores an empty question', async () => {
    await loaded();

    expect(await store.ask('   ', 'typed')).toBe(false);

    expect(ask).not.toHaveBeenCalled();
  });

  it('asks for a hint, and the server raises the level', async () => {
    await loaded();
    ask.mockImplementation(() => answer(['Mira el bucle.'], 1));

    expect(await store.requestHint()).toBe(true);

    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ kind: 'hint', message: undefined }));
    expect(store.turns()[0]).toMatchObject({ trigger: 'hint', studentMessage: null, hintLevel: 1 });
    expect(store.hintLevel()).toBe(1);
  });

  it('shows the answer while it arrives, and one at a time', async () => {
    await loaded();
    const rest = deferred<void>();
    ask.mockImplementation(() => answer(['Ya ', 'está.'], 1, { waitFor: rest.promise }));

    const asking = store.requestHint();
    await vi.waitFor(() => expect(store.turns()[0]?.hintLevel).toBe(1));

    expect(store.answering()).toBe(true);
    expect(store.turns()[0]).toMatchObject({ status: 'answering', answer: '' });
    expect(store.canAsk()).toBe(false);
    await store.ask('¿Y otra?', 'typed');
    expect(ask).toHaveBeenCalledTimes(1);

    rest.resolve();
    await asking;
    expect(store.answering()).toBe(false);
    expect(store.turns()[0]).toMatchObject({ status: 'done', answer: 'Ya está.' });
  });

  it('keeps what the student asked when the answer fails halfway, and asks again on retry', async () => {
    await loaded();
    ask.mockImplementationOnce(async function* () {
      yield { type: 'meta', emotion: 'joy', intensity: 1, hintLevel: 1 };
      yield { type: 'delta', text: 'A medias' };
      throw new DataError('network');
    });

    await store.ask('¿Qué falla?', 'call');

    const [failed] = store.turns();
    expect(failed).toMatchObject({
      studentMessage: '¿Qué falla?',
      channel: 'call',
      status: 'failed',
      answer: '',
      error: new DataError('network'),
    });
    expect(store.canAsk()).toBe(true);
    expect(store.announcement()).toBe('');

    await store.retry(failed.id);

    // The same request again, so the server can give back an answer it had already recorded
    expect(ask).toHaveBeenLastCalledWith(
      expect.objectContaining({
        requestId: failed.id,
        kind: 'question',
        message: '¿Qué falla?',
        channel: 'call',
      }),
    );
    expect(store.turns()).toHaveLength(1);
    expect(store.turns()[0].id).toBe(failed.id);
    expect(store.turns()[0]).toMatchObject({ status: 'done', answer: 'Hola, ¿qué tal?' });
  });

  it('asks again for a hint that failed', async () => {
    await loaded();
    ask.mockImplementationOnce(() => failing(new DataError('network')));

    await store.requestHint();
    await store.retry(store.turns()[0].id);

    expect(ask).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'hint', message: undefined }),
    );
    expect(store.turns()[0]).toMatchObject({ trigger: 'hint', status: 'done' });
  });

  it('retries only a turn that failed', async () => {
    await loaded();
    await store.ask('¿Qué falla?', 'typed');

    await store.retry(store.turns()[0].id);
    await store.retry('unknown');

    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('shows nothing when the tutor chooses to keep quiet', async () => {
    await loaded();
    ask.mockImplementation(() => answer([], 1, { silent: true }));

    expect(await store.ask('…', 'typed')).toBe(false);

    expect(store.turns()).toEqual([]);
    expect(store.reaction()).toBeNull();
  });

  it('counts an answer that ends without done as finished', async () => {
    await loaded();
    ask.mockImplementation(async function* () {
      yield { type: 'meta', emotion: 'joy', intensity: 1, hintLevel: 1 };
      yield { type: 'delta', text: 'Sin final' };
    });

    await store.ask('¿Y?', 'typed');

    expect(store.turns()[0]).toMatchObject({ status: 'done', answer: 'Sin final' });
  });

  it('starts the conversation of the next exercise, ignoring a late answer of the previous one', async () => {
    await loaded();
    const rest = deferred<void>();
    ask.mockImplementation(() => answer(['Tarde'], 1, { waitFor: rest.promise }));
    const asking = store.ask('¿Y esto?', 'typed');
    await vi.waitFor(() => expect(store.turns()).toHaveLength(1));

    attempt.set(attemptOf('a2'));
    await loaded();
    rest.resolve();

    // It arrived whole, but in a conversation that is no longer on the screen
    expect(await asking).toBe(false);
    expect(history).toHaveBeenLastCalledWith('a2');
    expect(store.turns()).toEqual([]);
  });

  it('asks nothing while the code is longer than the server takes, as it would reject it (7.2b)', async () => {
    await loaded();
    codeTooLong.set(true);

    expect(store.canAsk()).toBe(false);
    expect(await store.requestHint()).toBe(false);
    await store.ask('¿Hola?', 'typed');
    expect(ask).not.toHaveBeenCalled();

    codeTooLong.set(false);
    expect(store.canAsk()).toBe(true);
  });

  it('only reads the conversation of a submitted attempt', async () => {
    attempt.set(attemptOf('a1', 'submitted'));
    await loaded();

    expect(store.readonly()).toBe(true);
    expect(store.canAsk()).toBe(false);
    expect(await store.requestHint()).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });

  it('waits for an attempt, and says when the conversation could not load', async () => {
    attempt.set(undefined);
    expect(store.canAsk()).toBe(false);
    await store.ask('¿Hola?', 'typed');
    expect(ask).not.toHaveBeenCalled();

    history.mockRejectedValueOnce(new DataError('network'));
    attempt.set(attemptOf('a1'));
    await vi.waitFor(() => {
      TestBed.tick();
      expect(store.loadError()).toEqual(new DataError('network'));
    });
    expect(store.turns()).toEqual([]);
    expect(store.canAsk()).toBe(false);

    store.reload();
    await loaded();
    expect(store.loadError()).toBeUndefined();
    expect(store.canAsk()).toBe(true);
  });

  describe('«¿Te ha ayudado?» (7.4i4)', () => {
    /** The conversation of the attempt with one answer of the tutor, already kept. */
    async function withAnswer(): Promise<string> {
      history.mockImplementation((id) =>
        Promise.resolve(historyOf(attemptOf(id), [interactionOf(id, 'hint', 1, 'Mira el bucle')])),
      );
      await loaded();
      return store.turns()[0].id;
    }

    it('says of an answer that it helped, and takes it back', async () => {
      const id = await withAnswer();

      await store.rate(id, true);

      expect(rateAnswer).toHaveBeenCalledWith('a1-Mira el bucle', true);
      expect(store.turns()[0].helpful).toBe(true);

      await store.rate(id, null);

      expect(rateAnswer).toHaveBeenLastCalledWith('a1-Mira el bucle', null);
      expect(store.turns()[0].helpful).toBeUndefined();
    });

    it('reads the thumb the student already gave', async () => {
      history.mockImplementation((id) =>
        Promise.resolve(
          historyOf(attemptOf(id), [
            { ...interactionOf(id, 'hint', 1, 'Mira el bucle'), helpful: false },
          ]),
        ),
      );
      await loaded();

      expect(store.turns()[0].helpful).toBe(false);
    });

    it('puts the thumb back and says so when it could not be saved', async () => {
      const id = await withAnswer();
      await store.rate(id, true);
      rateAnswer.mockRejectedValueOnce(new DataError('network'));

      await store.rate(id, false);

      expect(store.turns()[0].helpful).toBe(true);
      expect(store.ratingFailed()).toBe(id);

      rateAnswer.mockResolvedValueOnce();
      await store.rate(id, false);
      expect(store.ratingFailed()).toBeNull();
    });

    it('rates nothing of an answer that is not kept, or of a turn that is gone', async () => {
      await loaded();
      // A silent intervention is not kept, so there is no answer to rate
      ask.mockImplementationOnce(() => answer(['Ánimo'], 1, { silent: true }));
      await store.intervene('failures');

      await store.rate('gone', true);
      for (const turn of store.turns()) await store.rate(turn.id, true);

      expect(rateAnswer).not.toHaveBeenCalled();
    });

    it('keeps the thumb of an answer of this attempt when the conversation reloads', async () => {
      const id = await withAnswer();
      await store.rate(id, true);
      history.mockImplementation((attemptId) =>
        Promise.resolve(
          historyOf(attemptOf(attemptId), [
            { ...interactionOf(attemptId, 'hint', 1, 'Mira el bucle'), helpful: true },
          ]),
        ),
      );

      store.reload();
      await loaded();

      expect(store.turns()[0].helpful).toBe(true);
    });
  });

  describe('settled (7.1a3)', () => {
    it('resolves at once with no answer on its way', async () => {
      await loaded();

      await expect(store.settled()).resolves.toBeUndefined();
    });

    it('waits for every answer on its way, an intervention and a question asked meanwhile', async () => {
      await loaded();
      const proactive = deferred<void>();
      const question = deferred<void>();
      ask.mockImplementationOnce(() => answer(['Ánimo'], 1, { waitFor: proactive.promise }));
      ask.mockImplementationOnce(() => answer(['Mira'], 1, { waitFor: question.promise }));
      const stepping = store.intervene('failures');
      await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
      let done = false;
      const settling = store.settled().then(() => (done = true));

      proactive.resolve();
      await stepping;
      // A question asked while it waited is waited for too
      const asking = store.ask('¿Y ahora?', 'typed');
      await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(2));
      await Promise.resolve();
      expect(done).toBe(false);
      question.resolve();
      await asking;
      await settling;

      expect(done).toBe(true);
    });

    it('resolves when the answer fails too', async () => {
      await loaded();
      ask.mockImplementationOnce(() => failing(new Error('offline')));

      const asking = store.requestHint();
      await store.settled();

      expect(await asking).toBe(false);
    });
  });

  describe('stepping in on its own (2.7)', () => {
    it('sends the reason, and the turn shows up with its first words', async () => {
      await loaded();
      const rest = deferred<void>();
      ask.mockImplementation(() => answer(['¿Sigues ', 'ahí?'], 1, { waitFor: rest.promise }));

      const stepping = store.intervene('idle');
      await vi.waitFor(() => expect(store.intervening()).toBe(true));

      // Until the first words arrive nothing shows: neither a turn nor «answering»
      expect(store.turns()).toEqual([]);
      expect(store.answering()).toBe(false);
      rest.resolve();
      expect(await stepping).toBe(true);

      expect(ask).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'proactive', reason: 'idle', attemptId: 'a1' }),
      );
      expect(store.turns()).toEqual([
        expect.objectContaining({
          trigger: 'proactive',
          reason: 'idle',
          studentMessage: null,
          answer: '¿Sigues ahí?',
          hintLevel: 1,
          status: 'done',
          fresh: true,
        }),
      ]);
      expect(store.intervening()).toBe(false);
      expect(store.reaction()).not.toBeNull();
    });

    it('knows what answered when it steps in (7.4k5)', async () => {
      await loaded();
      ask.mockImplementationOnce(() =>
        answer(['¿Sigues ahí?'], 1, { answeredBy: { promptVersion: 'v10', model: 'flash' } }),
      );

      expect(await store.intervene('idle')).toBe(true);

      expect(store.turns()[0].answeredBy).toEqual({ promptVersion: 'v10', model: 'flash' });
    });

    it('leaves nothing when the tutor keeps quiet', async () => {
      await loaded();
      ask.mockImplementation(() => answer([], 1, { silent: true }));

      expect(await store.intervene('failures')).toBe(false);

      expect(store.turns()).toEqual([]);
      expect(store.reaction()).toBeNull();
      expect(store.intervening()).toBe(false);
    });

    it('leaves nothing, not even an error, when it fails before or halfway', async () => {
      await loaded();
      ask.mockImplementationOnce(() => failing(new DataError('rate_limited')));
      ask.mockImplementationOnce(async function* () {
        yield { type: 'meta', emotion: 'joy', intensity: 1, hintLevel: 1 };
        yield { type: 'delta', text: 'A medias' };
        throw new DataError('network');
      });

      expect(await store.intervene('failures')).toBe(false);
      expect(await store.intervene('failures')).toBe(false);

      expect(store.turns()).toEqual([]);
      expect(store.reaction()).toBeNull();
    });

    it('leaves nothing when it ends without a word', async () => {
      await loaded();
      ask.mockImplementation(() => answer([]));

      expect(await store.intervene('idle')).toBe(false);

      expect(store.turns()).toEqual([]);
    });

    it('is dropped when the student asked meanwhile and is still being answered', async () => {
      await loaded();
      const proactive = deferred<void>();
      const question = deferred<void>();
      ask.mockImplementationOnce(() => answer(['Tarde'], 1, { waitFor: proactive.promise }));
      ask.mockImplementationOnce(() => answer(['Primero'], 1, { waitFor: question.promise }));

      const stepping = store.intervene('failures');
      await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
      // The student can still ask: the intervention is not seen yet
      const asking = store.ask('¿Qué falla?', 'typed');
      proactive.resolve();

      expect(await stepping).toBe(false);
      question.resolve();
      await asking;
      expect(store.turns().map((turn) => turn.answer)).toEqual(['Primero']);
    });

    it('is dropped when the student opened another exercise meanwhile', async () => {
      await loaded();
      const rest = deferred<void>();
      ask.mockImplementation(() => answer(['Tarde'], 1, { waitFor: rest.promise }));
      const stepping = store.intervene('idle');
      await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));

      attempt.set(attemptOf('a2'));
      await loaded();
      rest.resolve();

      expect(await stepping).toBe(false);
      expect(store.turns()).toEqual([]);
    });

    it('sends nothing when the student cannot ask, or with another on its way', async () => {
      expect(await store.intervene('idle')).toBe(false);
      await loaded();
      const rest = deferred<void>();
      ask.mockImplementation(() => answer(['Una'], 1, { waitFor: rest.promise }));

      const first = store.intervene('idle');
      expect(await store.intervene('failures')).toBe(false);
      rest.resolve();
      await first;

      expect(ask).toHaveBeenCalledTimes(1);
    });

    it('is dropped when the one who asked for it no longer wants it as its first words arrive', async () => {
      await loaded();
      let wanted = true;
      const rest = deferred<void>();
      ask.mockImplementation(() => answer(['Tarde'], 1, { waitFor: rest.promise }));

      const stepping = store.intervene('idle', () => wanted);
      await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
      // The student started writing a question meanwhile, for instance
      wanted = false;
      rest.resolve();

      expect(await stepping).toBe(false);
      expect(store.turns()).toEqual([]);
    });

    it('runs the actions that only change the screen once it arrives whole', async () => {
      const mark = vi.fn();
      TestBed.inject(ToolRegistry).register(
        appTool(TUTOR_TOOL.highlightLines, mark),
        TestBed.inject(DestroyRef),
      );
      await loaded();
      ask.mockImplementation(async function* () {
        yield {
          type: 'meta',
          emotion: 'encouragement',
          intensity: 1,
          hintLevel: 1,
          actions: [{ name: 'highlightLines', arguments: { lines: [{ line: 2, note: 'Aquí' }] } }],
        } satisfies TutorEvent;
        yield { type: 'delta', text: 'Mira la línea 2.' } satisfies TutorEvent;
      });

      await store.intervene('failures');

      expect(mark).toHaveBeenCalled();
      expect(store.turns()[0].actions[0].status).toBe('done');
    });

    it.each(['failures', 'idle'] as const)(
      'reacts in reduced to help for %s, whatever its intensity: the student asked for nothing',
      async (reason) => {
        await loaded();
        ask.mockImplementation(async function* () {
          yield {
            type: 'meta',
            emotion: 'encouragement',
            intensity: 3,
            hintLevel: 1,
            reaction: 'eyes',
          };
          yield { type: 'delta', text: 'Llevas un rato.' };
        });

        await store.intervene(reason);

        const [turn] = store.turns();
        expect(store.reaction()).toEqual({
          id: turn.id,
          kind: 'eyes',
          intensity: 3,
          reduced: true,
        });
      },
    );

    it('reacts in full to an achievement, and to what the student asked', async () => {
      await loaded();
      ask.mockImplementation(async function* () {
        yield {
          type: 'meta',
          emotion: 'celebration',
          intensity: 3,
          hintLevel: 1,
          reaction: 'party',
        };
        yield { type: 'delta', text: '¡Lo tienes!' };
      });

      await store.intervene('achievement');
      expect(store.reaction()).toEqual({ id: store.turns()[0].id, kind: 'party', intensity: 3 });

      await store.ask('¿Y ahora?', 'typed');
      expect(store.reaction()).toEqual({ id: store.turns()[1].id, kind: 'party', intensity: 3 });
    });
  });

  it('gives the events loaded with the conversation, and none until then', async () => {
    const events = [testEvents.run('a1', Date.parse('2026-11-09T10:01:00.000Z'), ['t1'])];
    history.mockResolvedValue({ ...historyOf(attemptOf('a1')), events });

    expect(store.loadedEvents()).toEqual([]);
    await loaded();

    expect(store.loadedEvents()).toEqual(events);
  });

  it('keeps the question half written, which stops the tutor stepping in (2.7)', () => {
    expect(store.draft()).toBe('');
    expect(store.drafting()).toBe(false);

    store.setDraft('¿Por qué ');
    expect(store.draft()).toBe('¿Por qué ');
    expect(store.drafting()).toBe(true);

    store.setDraft('   ');
    expect(store.drafting()).toBe(false);
  });

  it('knows whether the question being written was dictated, even if retouched by hand (7.4i1)', () => {
    expect(store.draftChannel()).toBe('typed');

    store.setDraft('¿Por qué falla', true);
    expect(store.draftChannel()).toBe('dictated');

    store.setDraft('¿Por qué falla la prueba?');
    expect(store.draftChannel()).toBe('dictated');

    store.setDraft('');
    expect(store.draftChannel()).toBe('typed');

    store.setDraft('Escrito');
    expect(store.draftChannel()).toBe('typed');
  });

  describe('with the tools of the tutor (2.5e)', () => {
    const progress = vi.fn(() => ({ pending: 3 }));
    const settings = vi.fn((changes: object) => ({
      changed: changes,
      previous: { theme: 'light' },
    }));
    const open = vi.fn((): unknown => ({ opened: 'Suma' }));

    beforeEach(() => {
      progress.mockClear();
      settings.mockClear();
      open.mockClear();
      const registry = TestBed.inject(ToolRegistry);
      const destroyRef = TestBed.inject(DestroyRef);
      for (const tool of [
        appTool(TUTOR_TOOL.getMyProgress, progress),
        appTool(TUTOR_TOOL.updateSettings, settings),
        appTool(TUTOR_TOOL.openExercise, open),
        appTool(TUTOR_TOOL.highlightLines, ({ lines }) => store.mark(lines)),
      ]) {
        registry.register(tool, destroyRef);
      }
    });

    /** An answer with actions, as the server sends them. */
    async function* acting(actions: { name: string; arguments: object }[]) {
      yield {
        type: 'meta',
        emotion: 'joy',
        intensity: 1,
        hintLevel: 1,
        actions: actions as { name: string; arguments: Record<string, unknown> }[],
      } satisfies TutorEvent;
      yield { type: 'delta', text: 'Listo.' } satisfies TutorEvent;
      yield { type: 'done', interactionId: 'i1', silent: false } satisfies TutorEvent;
    }

    async function* querying(calls: { name: string; arguments: object }[]) {
      yield {
        type: 'query',
        calls: calls as { name: string; arguments: Record<string, unknown> }[],
      } satisfies TutorEvent;
    }

    it('reads the data the tutor asks for and asks again with them, once', async () => {
      ask
        .mockImplementationOnce(() =>
          querying([
            { name: 'getMyProgress', arguments: {} },
            { name: 'getSettings', arguments: {} },
          ]),
        )
        .mockImplementationOnce(() => answer(['Te quedan 3.']));
      await loaded();

      await store.ask('¿Cuántos me quedan?', 'typed');

      expect(ask).toHaveBeenCalledTimes(2);
      const [first] = ask.mock.calls[0];
      const [second] = ask.mock.calls[1];
      expect(first.results).toBeUndefined();
      expect(second).toEqual({
        ...first,
        results: [
          { name: 'getMyProgress', arguments: {}, result: { pending: 3 } },
          {
            name: 'getSettings',
            arguments: {},
            result: { error: 'The tool getSettings is not available here' },
          },
        ],
      });
      expect(second.requestId).toBe(first.requestId);
      const [turn] = store.turns();
      expect(turn.queried).toEqual(['getMyProgress', 'getSettings']);
      // What they gave, as the tutor got them, for «Informar de un problema» (7.4k5)
      expect(turn.queryResults).toEqual(second.results);
      expect(turn.answer).toBe('Te quedan 3.');
      expect(turn.status).toBe('done');
    });

    it('never asks a third time, even if the answer asks for data again', async () => {
      ask.mockImplementation(() => querying([{ name: 'getMyProgress', arguments: {} }]));
      await loaded();

      await store.ask('¿Cuántos me quedan?', 'typed');

      expect(ask).toHaveBeenCalledTimes(2);
      expect(store.turns()[0].status).toBe('done');
    });

    it('runs at once what only changes the screen, and waits for the student with the rest', async () => {
      ask.mockImplementationOnce(() =>
        acting([
          { name: 'highlightLines', arguments: { lines: [{ line: 2 }] } },
          { name: 'openExercise', arguments: { exercise: 'next' } },
          { name: 'updateSettings', arguments: { language: 'en' } },
          { name: 'updateSettings', arguments: { theme: 'dark' } },
        ]),
      );
      await loaded();

      await store.ask('Hazlo todo', 'typed');

      expect(store.marks()).toEqual([{ line: 2 }]);
      expect(store.turns()[0].actions.map((action) => action.status)).toEqual([
        'done',
        'pending',
        'pending',
        'done',
      ]);
      expect(open).not.toHaveBeenCalled();
      expect(settings).toHaveBeenCalledTimes(1);

      await store.runAction(store.turns()[0].id, 1);
      expect(open).toHaveBeenCalledWith({ exercise: 'next' }, expect.anything());
      expect(store.turns()[0].actions[1]).toEqual(
        expect.objectContaining({ status: 'done', result: { opened: 'Suma' } }),
      );

      // Once done, pressing again does nothing; and there is nothing at an index without action
      await store.runAction(store.turns()[0].id, 1);
      await store.runAction(store.turns()[0].id, 9);
      await store.runAction('another-turn', 0);
      expect(open).toHaveBeenCalledTimes(1);
    });

    it('runs nothing of what the chat draws, done as it arrives (7.4k4b)', async () => {
      const shown = {
        name: 'showData',
        arguments: { query: 'getMyProgress', as: 'progress' },
        data: { total: {} },
      };
      ask.mockImplementationOnce(() =>
        acting([
          shown,
          { name: 'suggestReplies', arguments: { replies: ['Sí', 'No'] } },
          { name: 'highlightLines', arguments: { lines: [{ line: 2 }] } },
        ]),
      );
      await loaded();

      await store.ask('¿Cuántos me quedan?', 'typed');

      const [turn] = store.turns();
      expect(turn.actions.map((action) => action.status)).toEqual(['done', 'done', 'done']);
      expect(turn.actions[0].call).toEqual(shown);
      expect(turn.actions[0]).not.toHaveProperty('result');
      expect(store.marks()).toEqual([{ line: 2 }]);
    });

    it('changes only the action of its own answer', async () => {
      ask
        .mockImplementationOnce(() =>
          acting([{ name: 'openExercise', arguments: { exercise: 'next' } }]),
        )
        .mockImplementationOnce(() =>
          acting([{ name: 'openExercise', arguments: { exercise: 'next' } }]),
        );
      await loaded();
      await store.ask('Uno', 'typed');
      await store.ask('Otro', 'typed');

      await store.runAction(store.turns()[1].id, 0);

      expect(store.turns().map((turn) => turn.actions[0].status)).toEqual(['pending', 'done']);
    });

    it('says when an action failed, and lets the student try it again', async () => {
      open.mockImplementationOnce(() => {
        throw new ToolError('No such exercise');
      });
      ask.mockImplementationOnce(() =>
        acting([{ name: 'openExercise', arguments: { exercise: 'next' } }]),
      );
      await loaded();
      await store.ask('Ábrelo', 'typed');
      const turnId = store.turns()[0].id;

      await store.runAction(turnId, 0);
      expect(store.turns()[0].actions[0].status).toBe('failed');

      await store.runAction(turnId, 0);
      expect(store.turns()[0].actions[0].status).toBe('done');
    });

    it('undoes the settings the tutor changed, and only those', async () => {
      ask.mockImplementationOnce(() =>
        acting([
          { name: 'updateSettings', arguments: { theme: 'dark' } },
          { name: 'highlightLines', arguments: { lines: [] } },
        ]),
      );
      await loaded();
      await store.ask('Modo oscuro', 'typed');
      const turnId = store.turns()[0].id;

      await store.undoAction(turnId, 1);
      expect(settings).toHaveBeenCalledTimes(1);

      await store.undoAction(turnId, 0);
      expect(settings).toHaveBeenLastCalledWith({ theme: 'light' }, expect.anything());
      expect(store.turns()[0].actions[0].status).toBe('undone');

      await store.undoAction(turnId, 0);
      expect(settings).toHaveBeenCalledTimes(2);
    });

    it('keeps the action done if undoing it fails', async () => {
      ask.mockImplementationOnce(() =>
        acting([{ name: 'updateSettings', arguments: { theme: 'dark' } }]),
      );
      await loaded();
      await store.ask('Modo oscuro', 'typed');
      settings.mockImplementationOnce(() => {
        throw new ToolError('Storage is full');
      });

      await store.undoAction(store.turns()[0].id, 0);

      expect(store.turns()[0].actions[0].status).toBe('done');
    });

    it('drops the actions of an answer that failed', async () => {
      ask.mockImplementationOnce(async function* () {
        yield* acting([{ name: 'highlightLines', arguments: { lines: [{ line: 1 }] } }]);
        throw new DataError('network');
      });
      await loaded();

      await store.ask('Márcalo', 'typed');

      expect(store.turns()[0]).toEqual(
        expect.objectContaining({ status: 'failed', actions: [], queried: [] }),
      );
      expect(store.turns()[0].queryResults).toBeUndefined();
      expect(store.marks()).toEqual([]);
    });

    it('shows what the tutor did in an earlier visit, without doing it again', async () => {
      history.mockResolvedValue(
        historyOf(attemptOf('a1'), [
          {
            ...interactionOf('a1', 'question', 1, 'Te dejo el botón'),
            actions: [{ name: 'openExercise', arguments: { exercise: 'next' } }],
          },
        ]),
      );
      await loaded();

      expect(store.turns()[0].actions).toEqual([
        { call: { name: 'openExercise', arguments: { exercise: 'next' } }, status: 'past' },
      ]);
      await store.runAction(store.turns()[0].id, 0);
      expect(open).not.toHaveBeenCalled();
    });
  });

  it('keeps where the tutor marks the code and points, for the exercise open now', async () => {
    await loaded();
    expect(store.marks()).toEqual([]);
    expect(store.pointer()).toBeNull();

    store.clearMarks();
    store.mark([{ line: 3, note: 'Aquí' }]);
    store.pointAt('example', 2);
    expect(store.marks()).toEqual([{ line: 3, note: 'Aquí' }]);
    expect(store.pointer()).toEqual({ target: 'example', example: 2, id: expect.any(String) });

    const first = store.pointer();
    store.pointAt('example', 2);
    expect(store.pointer()).not.toBe(first);
    store.pointAt('hiddenTests');
    expect(store.pointer()).toEqual({ target: 'hiddenTests', id: expect.any(String) });

    store.clearMarks();
    expect(store.marks()).toEqual([]);

    store.mark([{ line: 1 }]);
    attempt.set(attemptOf('a2'));
    expect(store.marks()).toEqual([]);
    expect(store.pointer()).toBeNull();
  });
  describe('the general conversation, without an attempt (7.4k, D-139)', () => {
    let conversation: ReturnType<typeof vi.fn<TutorService['conversation']>>;
    let converse: ReturnType<typeof vi.fn<TutorService['converse']>>;
    let general: TutorStore;
    let mascotHistory: ReturnType<typeof signal<boolean>>;
    let session: {
      read: ReturnType<typeof vi.fn>;
      save: ReturnType<typeof vi.fn>;
      clear: ReturnType<typeof vi.fn>;
    };
    let clearConversation: ReturnType<typeof vi.fn<TutorService['clearConversation']>>;

    const past: GeneralInteraction = {
      id: 'g1',
      studentMessage: '¿Qué es un bucle?',
      transcript: 'Una forma de repetir.',
      emotion: 'joy',
      intensity: 2,
      elusion: false,
      actions: [{ name: 'navigate', arguments: { to: 'settings' } }],
      promptVersion: 'v0',
      createdAt: '2026-11-09T10:05:00.000Z',
    };

    beforeEach(() => {
      conversation = vi.fn<TutorService['conversation']>(() => Promise.resolve([past]));
      converse = vi.fn<TutorService['converse']>(() => answer(['Te ', 'ayudo.'], 2));
      clearConversation = vi.fn<TutorService['clearConversation']>(() => Promise.resolve());
      mascotHistory = signal(true);
      session = { read: vi.fn(() => []), save: vi.fn(), clear: vi.fn() };
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          TutorStore,
          { provide: AttemptService, useValue: { history } },
          { provide: TutorService, useValue: { ask, conversation, converse, clearConversation } },
          {
            provide: SettingsStore,
            useValue: {
              mascotHistory,
              mascotWelcomeSeen: signal(true),
              setMascotWelcomeSeen: vi.fn(),
            },
          },
          { provide: SessionConversation, useValue: session },
          // The student's area, as its route provides it (7.4o)
          provideStudentMascotArea(),
        ],
      });
      general = TestBed.inject(TutorStore);
    });

    async function generalLoaded(): Promise<void> {
      await vi.waitFor(() => {
        TestBed.tick();
        expect(general.loading()).toBe(false);
      });
    }

    it('loads the conversation of the student, as questions without a level or events', async () => {
      await generalLoaded();

      expect(general.general).toBe(true);
      expect(conversation).toHaveBeenCalledTimes(1);
      expect(history).not.toHaveBeenCalled();
      const [turn] = general.turns();
      expect(turn).toMatchObject({
        id: 'g1',
        trigger: 'question',
        studentMessage: '¿Qué es un bucle?',
        answer: 'Una forma de repetir.',
        hintLevel: null,
        fresh: false,
      });
      expect(turn.actions).toEqual([{ call: past.actions?.[0], status: 'past' }]);
      expect(general.loadedEvents()).toEqual([]);
      expect(general.readonly()).toBe(false);
      expect(general.codeTooLong()).toBe(false);
      expect(general.canAsk()).toBe(true);
    });

    it('asks only the question, with how it arrived and the language, and keeps no level', async () => {
      await generalLoaded();

      expect(await general.ask(' ¿Cómo va un for? ', 'dictated')).toBe(true);

      expect(converse).toHaveBeenCalledWith({
        requestId: general.turns()[1].id,
        message: '¿Cómo va un for?',
        channel: 'dictated',
        language: 'es',
      });
      expect(ask).not.toHaveBeenCalled();
      expect(general.turns()[1]).toMatchObject({ answer: 'Te ayudo.', hintLevel: null });
    });

    it('reads the data the tutor asks for and asks again with them', async () => {
      async function* querying(): AsyncGenerator<TutorEvent> {
        yield { type: 'query', calls: [{ name: 'getMyProgress', arguments: {} }] };
      }
      converse.mockImplementationOnce(querying).mockImplementationOnce(() => answer(['Tres.']));
      await generalLoaded();

      await general.ask('¿Qué me queda?', 'typed');

      const [[first], [second]] = converse.mock.calls;
      expect(first.results).toBeUndefined();
      expect(second).toEqual({
        ...first,
        results: [
          {
            name: 'getMyProgress',
            arguments: {},
            result: { error: 'The tool getMyProgress is not available here' },
          },
        ],
      });
    });

    it('has no hints or interventions, and offers no hint under a refusal', async () => {
      async function* refusal(): AsyncGenerator<TutorEvent> {
        yield { type: 'meta', emotion: 'surprise', intensity: 3, hintLevel: 1, elusion: true };
        yield { type: 'delta', text: 'Ábrelo.' };
        yield { type: 'done', interactionId: 'g2', silent: false };
      }
      converse.mockImplementation(refusal);
      await generalLoaded();

      expect(await general.requestHint()).toBe(false);
      expect(await general.intervene('idle')).toBe(false);
      await general.ask('Dame la solución', 'typed');

      expect(ask).not.toHaveBeenCalled();
      expect(general.turns().at(-1)?.elusion).toBe(true);
      expect(general.offersHelp()).toBe(false);
    });

    it('says the page the student is on, and drops a button that only goes there (D-143)', async () => {
      vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/alumno?grupo=dam');
      async function* going(): AsyncGenerator<TutorEvent> {
        yield {
          type: 'meta',
          emotion: 'joy',
          intensity: 2,
          hintLevel: 1,
          actions: [
            { name: 'navigate', arguments: { to: 'catalog' } },
            { name: 'navigate', arguments: { to: 'catalog', subject: 'web' } },
            { name: 'navigate', arguments: { to: 'settings' } },
          ],
        };
        yield { type: 'delta', text: 'Mira.' };
        yield { type: 'done', interactionId: 'g3', silent: false };
      }
      converse.mockImplementation(going);
      await generalLoaded();

      await general.ask('¿Qué me queda?', 'typed');

      expect(converse.mock.lastCall?.[0].page).toBe('catalog');
      expect(
        general
          .turns()
          .at(-1)
          ?.actions.map(({ call }) => call.arguments),
      ).toEqual([{ to: 'catalog', subject: 'web' }, { to: 'settings' }]);
    });

    it('sends no page from one the tutor cannot go to', async () => {
      vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/alumno/ejercicio/a-1');
      await generalLoaded();

      await general.ask('Hola', 'typed');

      expect(converse.mock.lastCall?.[0]).not.toHaveProperty('page');
    });

    it('keeps the conversation in the account by default, and never in an exercise', async () => {
      await generalLoaded();
      await general.ask('Hola', 'typed');

      expect(general.kept()).toBe(true);
      expect(store.kept()).toBe(true);
      expect(session.read).not.toHaveBeenCalled();
      expect(session.save).not.toHaveBeenCalled();
    });

    describe('kept only in this session (7.4k2, D-140)', () => {
      const saved: GeneralInteraction = {
        ...past,
        id: 's1',
        actions: undefined,
        promptVersion: '',
      };

      beforeEach(() => {
        mascotHistory.set(false);
        session.read.mockReturnValue([saved]);
      });

      it('shows the turns of this tab, without asking the server', async () => {
        await generalLoaded();

        expect(general.kept()).toBe(false);
        expect(session.read).toHaveBeenCalledWith(STUDENT_MASCOT_STORAGE);
        expect(conversation).not.toHaveBeenCalled();
        expect(general.turns().map((turn) => turn.id)).toEqual(['s1']);
        // Kept before 7.4k5, it does not say what answered
        expect(general.turns()[0].answeredBy).toBeUndefined();
      });

      it('keeps in the tab what answered each turn, and reads it back (7.4k5)', async () => {
        session.read.mockReturnValue([{ ...saved, promptVersion: 'g3', model: 'flash' }]);
        converse.mockImplementationOnce(() =>
          answer(['Vale.'], 1, { answeredBy: { promptVersion: 'g3', model: 'flash' } }),
        );
        await generalLoaded();

        expect(general.turns()[0].answeredBy).toEqual({ promptVersion: 'g3', model: 'flash' });
        await general.ask('Hola', 'typed');

        const kept = session.save.mock.lastCall?.[1] as GeneralInteraction[];
        expect(kept[1]).toMatchObject({ promptVersion: 'g3', model: 'flash' });
      });

      it('reads back a turn without its model, as an older answer was kept', async () => {
        session.read.mockReturnValue([{ ...saved, promptVersion: 'g3' }]);
        await generalLoaded();

        expect(general.turns()[0].answeredBy).toEqual({ promptVersion: 'g3' });
      });

      it('sends the latest answered turns with the question, and keeps them in the tab', async () => {
        converse
          .mockImplementationOnce(() => failing(new DataError('network', 'Offline')))
          .mockImplementationOnce(() => answer(['Vale.']))
          .mockImplementationOnce(async function* (): AsyncGenerator<TutorEvent> {
            yield {
              type: 'meta',
              emotion: 'joy',
              intensity: 2,
              hintLevel: 1,
              actions: [{ name: 'navigate', arguments: { to: 'progress' } }],
            };
            yield { type: 'delta', text: 'Mira.' };
            yield { type: 'done', interactionId: null, silent: false };
          });
        await generalLoaded();

        expect(await general.ask('Primera', 'typed')).toBe(false);
        expect(await general.ask('Segunda', 'dictated')).toBe(true);
        await general.ask('Tercera', 'typed');

        const sent = converse.mock.calls.map(([request]) => request.session);
        expect(sent[1]).toEqual([
          {
            studentMessage: '¿Qué es un bucle?',
            transcript: 'Una forma de repetir.',
            elusion: false,
          },
        ]);
        expect(sent[2]).toEqual([
          {
            studentMessage: '¿Qué es un bucle?',
            transcript: 'Una forma de repetir.',
            elusion: false,
          },
          { studentMessage: 'Segunda', transcript: 'Vale.', elusion: false },
        ]);
        const kept = session.save.mock.lastCall?.[1] as GeneralInteraction[];
        expect(kept.map((turn) => turn.studentMessage)).toEqual([
          '¿Qué es un bucle?',
          'Segunda',
          'Tercera',
        ]);
        expect(kept[1]).toMatchObject({
          channel: 'dictated',
          transcript: 'Vale.',
          promptVersion: '',
        });
        expect(kept[1].actions).toBeUndefined();
        expect(kept[2].actions).toEqual([{ name: 'navigate', arguments: { to: 'progress' } }]);
      });
    });

    it('clears the whole conversation, the kept one and the one of this session', async () => {
      await generalLoaded();

      await general.clearConversation();

      expect(clearConversation).toHaveBeenCalledTimes(1);
      expect(session.clear).toHaveBeenCalledExactlyOnceWith(STUDENT_MASCOT_STORAGE);
      expect(general.turns()).toEqual([]);
    });

    it('changes nothing when the server could not clear it', async () => {
      clearConversation.mockRejectedValue(new DataError('network', 'Offline'));
      await generalLoaded();

      await expect(general.clearConversation()).rejects.toBeInstanceOf(DataError);

      expect(session.clear).not.toHaveBeenCalled();
      expect(general.turns()).toHaveLength(1);
    });
  });
});

describe('TutorStore with an area that hides names from the model (7.4o, D-174)', () => {
  const conversation = vi.fn<TutorService['conversation']>();
  let converse: ReturnType<typeof vi.fn<MascotArea['converse']>>;
  let prepare: ReturnType<typeof vi.fn<() => Promise<void>>>;
  let session: {
    read: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };
  const summary = vi.fn((args: { student: string }) => ({ student: args.student, solved: 3 }));
  const kept = signal(false);
  let store: TutorStore;

  /** «Aya Benali» is «Alumno 1» to the model, as the teacher's area does. */
  const hide = (text: string) => text.replaceAll('Aya Benali', 'Alumno 1');
  const show = (value: unknown): unknown =>
    typeof value === 'string'
      ? value.replaceAll('Alumno 1', 'Aya Benali')
      : Array.isArray(value)
        ? value.map(show)
        : value && typeof value === 'object'
          ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, show(item)]))
          : value;

  beforeEach(() => {
    conversation.mockClear();
    summary.mockClear();
    converse = vi.fn<MascotArea['converse']>(() => answer(['Vale.']));
    prepare = vi.fn(() => Promise.resolve());
    session = { read: vi.fn(() => []), save: vi.fn(), clear: vi.fn() };
    kept.set(false);
    const area: MascotArea = {
      kept,
      storage: 'teacher',
      pageAt: (url) => (url === '/docente/en-vivo' ? 'live' : undefined),
      converse,
      goesWhereItIs: (call, page) => call.arguments['to'] === page,
      intro: 'Pregúntame por tus grupos.',
      suggestions: [],
      privacy: {
        prepare,
        outgoingText: hide,
        outgoingData: (value) => JSON.parse(hide(JSON.stringify(value))) as unknown,
        incoming: <T>(value: T) => show(value) as T,
      },
    };
    TestBed.configureTestingModule({
      providers: [
        TutorStore,
        { provide: AttemptService, useValue: {} },
        { provide: TutorService, useValue: { conversation } },
        { provide: SessionConversation, useValue: session },
        { provide: MASCOT_AREA, useValue: area },
      ],
    });
    TestBed.inject(ToolRegistry).register(
      appTool(TEACHER_TOOL.getStudentSummary, summary),
      TestBed.inject(DestroyRef),
    );
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/docente/en-vivo');
    store = TestBed.inject(TutorStore);
  });

  async function loaded(): Promise<void> {
    await vi.waitFor(() => {
      TestBed.tick();
      expect(store.loading()).toBe(false);
    });
  }

  it('keeps it only in the tab of its area, never asking the server for it', async () => {
    await loaded();

    expect(store.kept()).toBe(false);
    expect(session.read).toHaveBeenCalledWith('teacher');
    expect(conversation).not.toHaveBeenCalled();
  });

  it('sends the question, the turns of the session and the data without the names', async () => {
    session.read.mockReturnValue([
      {
        id: 's1',
        studentMessage: '¿Y Aya Benali?',
        transcript: 'Aya Benali va bien.',
        emotion: 'joy',
        intensity: 2,
        elusion: false,
        promptVersion: '',
        createdAt: '2026-12-11T10:00:00.000Z',
      },
    ]);
    async function* querying(): AsyncGenerator<TutorEvent> {
      yield {
        type: 'query',
        calls: [{ name: 'getStudentSummary', arguments: { student: 'Alumno 1' } }],
      };
    }
    converse.mockImplementationOnce(querying);
    await loaded();

    expect(await store.ask('¿Cómo va Aya Benali?', 'typed')).toBe(true);

    expect(prepare).toHaveBeenCalledTimes(2);
    const [[first], [second]] = converse.mock.calls;
    expect(first).toMatchObject({
      message: '¿Cómo va Alumno 1?',
      page: 'live',
      session: [
        { studentMessage: '¿Y Alumno 1?', transcript: 'Alumno 1 va bien.', elusion: false },
      ],
    });
    // The tool reads the real name; the model gets its own call back, and the data without it
    expect(summary).toHaveBeenCalledWith({ student: 'Aya Benali' }, expect.anything());
    expect(second.results).toEqual([
      {
        name: 'getStudentSummary',
        arguments: { student: 'Alumno 1' },
        result: { student: 'Alumno 1', solved: 3 },
      },
    ]);
  });

  it('shows the answer and its buttons with the names, also while it arrives', async () => {
    let release!: () => void;
    const waitFor = new Promise<void>((resolve) => (release = resolve));
    async function* naming(): AsyncGenerator<TutorEvent> {
      yield {
        type: 'meta',
        emotion: 'joy',
        intensity: 2,
        hintLevel: 1,
        actions: [
          { name: 'openTeacherPage', arguments: { to: 'student', student: 'Alumno 1' } },
          { name: 'openTeacherPage', arguments: { to: 'live' } },
        ],
      };
      yield { type: 'delta', text: 'Habla con Alum' };
      await waitFor;
      yield { type: 'delta', text: 'no 1.' };
      yield { type: 'done', interactionId: null, silent: false };
    }
    converse.mockImplementationOnce(naming);
    await loaded();

    const asked = store.ask('¿Quién?', 'typed');
    await vi.waitFor(() => expect(store.turns().at(-1)?.answer).toBe('Habla con Alum'));
    release();
    await asked;

    const turn = store.turns().at(-1);
    expect(turn?.answer).toBe('Habla con Aya Benali.');
    // The one to the page the teacher is on goes (D-143)
    expect(turn?.actions.map(({ call }) => call.arguments)).toEqual([
      { to: 'student', student: 'Aya Benali' },
    ]);
  });

  it('sends no turns of its own when the area keeps the conversation', async () => {
    kept.set(true);
    conversation.mockResolvedValue([]);
    await loaded();

    await store.ask('¿Y Aya Benali?', 'typed');

    expect(converse.mock.lastCall?.[0]).not.toHaveProperty('session');
    expect(converse.mock.lastCall?.[0].message).toBe('¿Y Alumno 1?');
  });

  it('sends nothing when it cannot read the names it must hide', async () => {
    prepare.mockRejectedValueOnce(new DataError('network', 'Offline'));
    await loaded();

    expect(await store.ask('¿Cómo va Aya Benali?', 'typed')).toBe(false);

    expect(converse).not.toHaveBeenCalled();
    expect(store.turns().at(-1)?.status).toBe('failed');
  });
});

describe('TutorStore in an exam (7.4i2, D-150)', () => {
  const on = signal(false);
  let ask: ReturnType<typeof vi.fn<TutorService['ask']>>;
  let check: ReturnType<typeof vi.fn<() => void>>;
  let store: TutorStore;

  beforeEach(() => {
    on.set(false);
    ask = vi.fn<TutorService['ask']>(() => failing(new DataError('tutor_off')));
    check = vi.fn<() => void>();
    const attempt = signal<Attempt | undefined>(attemptOf('a1'));
    TestBed.configureTestingModule({
      providers: [
        TutorStore,
        {
          provide: AttemptStore,
          useValue: { attempt, readonly: signal(false), codeTooLong: signal(false) },
        },
        {
          provide: AttemptService,
          useValue: { history: (id: string) => Promise.resolve(historyOf(attemptOf(id))) },
        },
        { provide: TutorService, useValue: { ask } },
        { provide: EXAM_MODE, useValue: { on, groups: signal([]), check } },
      ],
    });
    store = TestBed.inject(TutorStore);
  });

  async function loaded(): Promise<void> {
    await vi.waitFor(() => {
      TestBed.tick();
      expect(store.loading()).toBe(false);
    });
  }

  it('asks nothing while the tutor is off, not even an intervention', async () => {
    await loaded();
    on.set(true);

    expect(store.off()).toBe(true);
    expect(store.canAsk()).toBe(false);
    expect(await store.ask('¿Qué hago?', 'typed')).toBe(false);
    expect(await store.intervene('idle')).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });

  it('shows no error when the server says it is off: the question goes back to the field', async () => {
    await loaded();

    expect(await store.ask('¿Qué hago?', 'typed')).toBe(false);

    expect(store.turns()).toEqual([]);
    expect(store.draft()).toBe('¿Qué hago?');
    expect(check).toHaveBeenCalledOnce();
  });

  it('keeps what the student started writing meanwhile, and a hint has nothing to put back', async () => {
    await loaded();
    const asking = store.ask('¿Qué hago?', 'typed');
    store.setDraft('Otra cosa');
    await asking;
    expect(store.draft()).toBe('Otra cosa');

    store.setDraft('');
    expect(await store.requestHint()).toBe(false);
    expect(store.draft()).toBe('');
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('lets the area know when an intervention finds it off, without a turn', async () => {
    await loaded();

    expect(await store.intervene('idle')).toBe(false);

    expect(store.turns()).toEqual([]);
    expect(check).toHaveBeenCalledOnce();
  });
});

describe('waitsForStudent', () => {
  it('waits for the student to open a page or change the language, never to change the screen', () => {
    const call = (name: string, args: Record<string, unknown> = {}) => ({ name, arguments: args });
    expect(waitsForStudent(call('openExercise', { exercise: 'next' }))).toBe(true);
    expect(waitsForStudent(call('navigate', { to: 'data' }))).toBe(true);
    expect(waitsForStudent(call('updateSettings', { language: 'en' }))).toBe(true);
    expect(waitsForStudent(call('updateSettings', { theme: 'dark' }))).toBe(false);
    expect(waitsForStudent(call('highlightLines', { lines: [] }))).toBe(false);
    expect(waitsForStudent(call('unknown'))).toBe(true);
  });
});
