import { computed, DestroyRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { provideSessionOf, restoreSession } from '../../../auth/auth-testing';
import type { RecognitionPlace } from '../../../core/speech/speech-service';
import { FakeSpeechService, provideFakeSpeech } from '../../../core/speech/speech-testing';
import type { Attempt, AttemptHistory, StoredAttemptStatus } from '../../../data/attempt';
import { appTool, ToolRegistry } from '../../../core/tools/app-tool';
import { AttemptService } from '../../../data/attempt-service';
import { TUTOR_TOOL } from '../../../data/tutor/tutor-tools';
import { DataError } from '../../../data/data-error';
import type { HintLevel, TutorEvent, TutorInteraction, TutorRequest } from '../../../data/tutor';
import { TutorService } from '../../../data/tutor-service';
import { SettingsStore, settingKey } from '../../settings/settings-store';
import { StudentVoice } from '../../settings/student-voice';
import { AttemptStore } from '../attempt-store';
import type { UnsupportedReason } from '../../settings/unsupported-reason';
import { TutorSpeaker } from '../tutor-speaker';
import { TutorStore } from '../tutor-store';
import { type CallNotice, type CallState, VoiceCall } from '../voice-call';
import { HINT_WAIT_MS } from './hint-wait';
import { MAX_QUESTION_LENGTH } from './question-limit';
import { TutorPanel } from './tutor-panel';
import { Clipboard } from '@angular/cdk/clipboard';
import type { Exercise } from '../../../data/exercise';
import { SEED } from '../../../data/mock/fixtures/seed';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';
import { APP_VERSION } from '../../../core/app-version';
import type { TutorReportDraft } from '../../../data/tutor-report';
import type { Role } from '../../../data/user';
import { APP_PATHS } from '../../../core/app-paths';
import { provideStudentMascotArea } from '../../floating-tutor/student-mascot-area';

const TODAY = new Date().toISOString();
const LONG_AGO = '2026-10-13T09:00:00.000Z';

function attemptOf(status: StoredAttemptStatus = 'in_progress'): Attempt {
  return {
    id: 'a1',
    exerciseId: 'e3',
    userId: 'student-1',
    assignmentId: null,
    number: 1,
    currentCode: 'function sum(v) {}',
    finalCode: null,
    status,
    startedAt: LONG_AGO,
    finishedAt: null,
    updatedAt: LONG_AGO,
  };
}

function interactionOf(
  trigger: TutorInteraction['trigger'],
  transcript: string,
  { hintLevel = 1, createdAt = TODAY, studentMessage = null }: Partial<TutorInteraction> = {},
): TutorInteraction {
  return {
    id: `i-${transcript}`,
    attemptId: 'a1',
    trigger,
    hintLevel: hintLevel as HintLevel,
    studentMessage,
    transcript,
    emotion: 'joy',
    intensity: 1,
    elusion: false,
    promptVersion: 'v0',
    createdAt,
  };
}

/** A promise the test resolves when it wants. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

/** The tutor's answer: meta, the text in two chunks (the second one when `rest` resolves), done. */
async function* answer(
  request: TutorRequest,
  level: HintLevel,
  rest?: Promise<void>,
): AsyncGenerator<TutorEvent> {
  yield { type: 'meta', emotion: 'joy', intensity: 1, hintLevel: level };
  yield { type: 'delta', text: `Respuesta a ${request.kind}, ` };
  await rest;
  yield { type: 'delta', text: 'mira `total`.' };
  yield { type: 'done', interactionId: 'x', silent: false };
}

interface Setup {
  status?: StoredAttemptStatus;
  interactions?: TutorInteraction[];
  history?: AttemptService['history'];
  ask?: TutorService['ask'];
  /** False when a request is left pending: then the panel cannot become stable. */
  settle?: boolean;
  signedIn?: boolean;
  /** Who is signed in: a student, or a teacher trying the exercise. */
  role?: Role;
  /** What sending a report does: it resolves once sent. */
  report?: TutorService['report'];
  /** The tutor's voice; none, as in the teacher's preview. */
  speaker?: FakeSpeaker;
  /** The call with the tutor; none, as in the teacher's preview. */
  call?: FakeCall;
  /** The speech of the browser, with the voice on; none leaves it off. */
  speech?: FakeSpeechService;
  /** With a speech, whether the voice starts on (7.4i6); on by default. */
  voice?: boolean;
  /** The exercise, whose title heads the conversation downloaded. */
  exercise?: Exercise;
  /** What copying to the clipboard does: true once copied. */
  copy?: (text: string) => boolean;
  /** The teacher's try of the exercise, where nothing is kept (4.3e). */
  preview?: boolean;
  /** What rating an answer does («¿Te ha ayudado?», 7.4i4). */
  rateAnswer?: AttemptService['rateAnswer'];
}

/** What the panel reads of the tutor's voice. */
function fakeSpeaker({ available = true } = {}) {
  const speakingTurnId = signal<string | null>(null);
  return {
    available: signal(available),
    ready: signal(true),
    speakingTurnId,
    saying: signal<string | null>(null),
    said: signal<readonly string[]>([]),
    listen: vi.fn((turnId: string) => speakingTurnId.set(turnId)),
    stop: vi.fn(() => speakingTurnId.set(null)),
  };
}
type FakeSpeaker = ReturnType<typeof fakeSpeaker>;

/** What the panel reads of a call, and what it asks of it. */
function fakeCall({ canOffer = true } = {}) {
  const state = signal<CallState | null>(null);
  return {
    state,
    active: computed(() => state() !== null),
    canOffer: signal(canOffer),
    heard: signal(''),
    microphoneOpen: signal(false),
    notice: signal<CallNotice | null>(null),
    unsupported: signal<UnsupportedReason | null>(null),
    ring: vi.fn(),
    stopRinging: vi.fn(),
    start: vi.fn(() => state.set('listening')),
    hangUp: vi.fn(() => state.set(null)),
    hold: vi.fn(() => state.set('standby')),
    resume: vi.fn(() => state.set('listening')),
    interrupt: vi.fn(() => state.set('listening')),
    correct: vi.fn(() => {
      state.set('standby');
      return 'por qué falla';
    }),
  };
}
type FakeCall = ReturnType<typeof fakeCall>;

async function renderPanel({
  status = 'in_progress',
  interactions = [],
  history,
  ask,
  settle = true,
  signedIn = true,
  role = 'student',
  report = () => Promise.resolve(),
  speaker,
  call,
  speech,
  voice = true,
  exercise,
  copy = () => true,
  preview = false,
  rateAnswer = () => Promise.resolve(),
}: Setup = {}) {
  if (speech) localStorage.setItem(settingKey('voice', 'student-1'), String(voice));
  const attempt = signal(attemptOf(status));
  let hints = interactions.filter((interaction) => interaction.trigger === 'hint').length;
  const askTutor = vi.fn<TutorService['ask']>(
    ask ??
      ((request) =>
        answer(
          request,
          Math.min(request.kind === 'hint' ? ++hints : Math.max(hints, 1), 3) as HintLevel,
        )),
  );
  const reportTutor = vi.fn<TutorService['report']>(report);
  const rateTutor = vi.fn<AttemptService['rateAnswer']>(rateAnswer);
  const view = await render(TutorPanel, {
    inputs: { ...(exercise ? { exercise } : {}), ...(preview ? { preview } : {}) },
    providers: [
      { provide: Clipboard, useValue: { copy: vi.fn(copy) } },
      ...provideSessionOf(signedIn ? role : null),
      TutorStore,
      {
        provide: AttemptStore,
        useValue: {
          attempt,
          status: computed(() => attempt().status),
          readonly: computed(() => attempt().status === 'submitted'),
          codeTooLong: signal(false),
        },
      },
      {
        provide: AttemptService,
        useValue: {
          history:
            history ??
            ((): Promise<AttemptHistory> =>
              Promise.resolve({ attempt: attempt(), events: [], interactions })),
          rateAnswer: rateTutor,
        },
      },
      { provide: TutorService, useValue: { ask: askTutor, report: reportTutor } },
      speaker ? [{ provide: TutorSpeaker, useValue: speaker }] : [],
      call ? [{ provide: VoiceCall, useValue: call }] : [],
      speech ? [provideFakeSpeech(speech)] : [],
    ],
  });
  await restoreSession();
  if (settle) {
    await view.fixture.whenStable();
  } else {
    view.fixture.detectChanges();
  }
  return { ...view, askTutor, reportTutor, rateTutor, attempt };
}

function conversation(): HTMLElement {
  return screen.getByRole('group', { name: 'Conversación con el tutor' });
}

function mascots(): HTMLElement[] {
  return Array.from(document.querySelectorAll('app-mascot'));
}

describe('TutorPanel', () => {
  describe('the general conversation, outside an exercise (7.4k, D-139)', () => {
    async function renderGeneral(report: TutorService['report'] = () => Promise.resolve()) {
      const converse = vi.fn<TutorService['converse']>(async function* () {
        yield { type: 'meta', emotion: 'joy', intensity: 1, hintLevel: 1 };
        yield { type: 'delta', text: 'Te quedan 3.' };
        yield { type: 'done', interactionId: 'g1', silent: false };
      });
      const view = await render(TutorPanel, {
        inputs: { minimizable: true },
        providers: [
          ...provideSessionOf('student'),
          TutorStore,
          provideStudentMascotArea(),
          { provide: AttemptService, useValue: {} },
          {
            provide: TutorService,
            useValue: { conversation: () => Promise.resolve([]), converse, report },
          },
        ],
        routes: [{ path: '**', children: [] }],
      });
      await restoreSession();
      await view.fixture.whenStable();
      return { ...view, converse };
    }

    it('says what it is for and who sees it, without hints, and with its title in sight', async () => {
      await renderGeneral();

      expect(
        screen.getByText(/Pregúntame por tus ejercicios, por la app o por una duda de JavaScript/),
      ).toBeTruthy();
      expect(screen.getByText(/Esta conversación solo la ves tú/)).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'Tutor' }).classList).not.toContain('sr-only');
      // Which conversation it is, as the one mascot goes from one to the other (7.4k3)
      expect(screen.getByText('Conversación general').id).toBe('tutor-context');
      expect(screen.queryByText('Sin pistas pedidas')).toBeNull();
      expect(screen.queryByRole('button', { name: /Pedir pista/ })).toBeNull();
      const suggestions = within(screen.getByRole('list', { name: 'Preguntas sugeridas' }));
      expect(
        suggestions.getAllByRole('button').map((button) => button.textContent?.trim()),
      ).toEqual(['¿Qué me queda por hacer?', 'Practicar bucles', '¿Cómo se escribe un bucle for?']);
    });

    it('sends a suggestion as a question of the general conversation', async () => {
      const { converse } = await renderGeneral();

      await userEvent.click(screen.getByRole('button', { name: '¿Qué me queda por hacer?' }));

      expect(converse).toHaveBeenCalledWith(
        expect.objectContaining({ message: '¿Qué me queda por hacer?', channel: 'shortcut' }),
      );
      expect(await within(conversation()).findByText('Te quedan 3.')).toBeTruthy();
    });

    it('reports the general conversation with the page the student is on (7.4k5)', async () => {
      const report = vi.fn<TutorService['report']>(() => Promise.resolve());
      const { navigate } = await renderGeneral(report);
      await navigate(APP_PATHS.student.settings);
      await userEvent.click(screen.getByRole('button', { name: '¿Qué me queda por hacer?' }));
      await within(conversation()).findByText('Te quedan 3.');

      await chooseMore('Informar de un problema');
      const dialog = await screen.findByRole('dialog', { name: 'Informar de un problema' });
      expect(within(dialog).getByText('La página en la que estás.')).toBeTruthy();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }));
      await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

      const sent = report.mock.calls[0][0];
      expect(sent).toMatchObject({ conversation: 'general', page: 'settings' });
      expect(sent).not.toHaveProperty('attemptId');
    });

    it('copies the general conversation, without a title or code (7.4k5)', async () => {
      await renderGeneral();
      const copy = vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(true);
      await userEvent.click(screen.getByRole('button', { name: '¿Qué me queda por hacer?' }));
      await within(conversation()).findByText('Te quedan 3.');

      await chooseMore('Copiar la conversación');

      const [text] = copy.mock.calls[0];
      expect(text).toContain('Te quedan 3.');
      expect(text).not.toContain('Ejercicio:');
    });
  });

  it('has no banner of its own: outside <main>, as the mascot of the area is, it would sit inside its region', async () => {
    await renderPanel();

    expect(screen.getByRole('region', { name: 'Tutor' })).toBeTruthy();
    expect(screen.queryByRole('banner')).toBeNull();
  });

  it('greets the student, says what to expect and suggests how to start', async () => {
    await renderPanel();

    expect(screen.getByRole('region', { name: 'Tutor' })).toBeTruthy();
    expect(screen.getByText('¡Hola, Usuario!')).toBeTruthy();
    expect(screen.getByText(/No te daré la solución/)).toBeTruthy();
    expect(screen.getByText('Sin pistas pedidas')).toBeTruthy();
    const suggestions = within(screen.getByRole('list', { name: 'Preguntas sugeridas' }));
    expect(suggestions.getAllByRole('button').map((button) => button.textContent?.trim())).toEqual([
      '¿Por dónde empiezo?',
      'No entiendo el enunciado',
    ]);
  });

  it('greets without a name when it has none', async () => {
    await renderPanel({ signedIn: false });

    expect(screen.getByText('¡Hola!')).toBeTruthy();
  });

  it.each([
    ['tests_failed', '¿Por qué falla una de las pruebas?'],
    ['passed', '¿Se puede mejorar mi código?'],
  ] as const)('suggests what fits an attempt in %s', async (status, suggestion) => {
    await renderPanel({ status });

    expect(screen.getByRole('button', { name: suggestion })).toBeTruthy();
  });

  it('asks a suggested question in one click', async () => {
    const { askTutor, fixture } = await renderPanel();

    await userEvent.setup().click(screen.getByRole('button', { name: '¿Por dónde empiezo?' }));
    await fixture.whenStable();

    expect(askTutor).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'question',
        message: '¿Por dónde empiezo?',
        channel: 'shortcut',
      }),
    );
    expect(within(conversation()).getByText('¿Por dónde empiezo?')).toBeTruthy();
  });

  it('offers a hint or the statement under a refusal to give the solution', async () => {
    const refusal = {
      ...interactionOf('question', '¿Qué crees que hace falta?', {
        studentMessage: 'Dame la solución',
      }),
      elusion: true,
    };
    const { askTutor, fixture } = await renderPanel({ interactions: [refusal] });
    const user = userEvent.setup();

    const offer = within(screen.getByRole('list', { name: 'Cómo seguir' }));
    expect(offer.getAllByRole('button')).toEqual([
      offer.getByRole('button', { name: 'Dame una pista' }),
      offer.getByRole('button', { name: 'No entiendo el enunciado' }),
    ]);

    await user.click(offer.getByRole('button', { name: 'Dame una pista' }));
    await fixture.whenStable();
    expect(askTutor).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'hint' }));
    // The hint is an ordinary answer: the offer goes away
    expect(screen.queryByRole('list', { name: 'Cómo seguir' })).toBeNull();
  });

  it('asks about the statement from the offer under a refusal', async () => {
    const refusal = { ...interactionOf('question', 'No te la doy'), elusion: true };
    const { askTutor, fixture } = await renderPanel({ interactions: [refusal] });

    await userEvent.setup().click(
      within(screen.getByRole('list', { name: 'Cómo seguir' })).getByRole('button', {
        name: 'No entiendo el enunciado',
      }),
    );
    await fixture.whenStable();

    expect(askTutor).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'question', message: 'No entiendo el enunciado' }),
    );
  });

  it('moves the mascot with the emotion of each new answer, unless the reactions are off', async () => {
    const { fixture } = await renderPanel();
    const user = userEvent.setup();
    const moving = () => mascots().some((mascot) => mascot.classList.contains('mascot-move-tilt'));

    await user.click(screen.getByRole('button', { name: '¿Por dónde empiezo?' }));
    await fixture.whenStable();
    // Joy: a happy tilt
    expect(moving()).toBe(true);

    TestBed.inject(SettingsStore).setReactions('off');
    await fixture.whenStable();
    expect(moving()).toBe(false);
    localStorage.clear();
  });

  it('climbs the hint levels, saying what each one gives', async () => {
    // Each hint makes the student wait (7.4n1): the clock of the wait goes by at the pace of the test
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { fixture } = await renderPanel();
    const user = userEvent.setup();
    const hintButton = () => screen.getByRole('button', { name: /pista/ });
    // The conversation of this exercise, not the general one (7.4k3)
    expect(screen.getByRole('region', { name: 'Tutor' }).getAttribute('aria-describedby')).toBe(
      'tutor-context',
    );
    expect(screen.getByText('Sobre este ejercicio')).toBeTruthy();

    expect(screen.getByRole('button', { name: 'Pedir pista' })).toBeTruthy();
    expect(hintButton().getAttribute('aria-describedby')).toBeTruthy();

    for (let level = 1; level <= 3; level++) {
      await user.click(hintButton());
      await fixture.whenStable();
      vi.advanceTimersByTime(HINT_WAIT_MS);
      fixture.detectChanges();
    }
    vi.useRealTimers();

    expect(screen.getByText('Pista nivel 3 de 3 · Paso concreto')).toBeTruthy();
    expect(
      within(conversation())
        .getAllByText(/^Pista · nivel/)
        .map((chip) => chip.textContent),
    ).toEqual(['Pista · nivel 1', 'Pista · nivel 2', 'Pista · nivel 3']);
    expect(screen.getByRole('button', { name: 'Otra pista' })).toBeTruthy();
    // The answer marks its inline code
    expect(within(conversation()).getAllByText('total')[0].tagName).toBe('CODE');
  });

  describe('the wait between hints (7.4n1)', () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] }));
    afterEach(() => vi.useRealTimers());

    const hintButton = () => screen.getByRole('button', { name: /pista/ });
    const seconds = (count: number) => vi.advanceTimersByTime(count * 1000);

    it('tells why beside the button, not over the box to write to the tutor', async () => {
      const { fixture } = await renderPanel();

      const hint = fixture.debugElement
        .queryAll(By.directive(MatTooltip))
        .find(({ nativeElement }) => nativeElement === hintButton());

      expect(hint?.injector.get(MatTooltip).position).toBe('after');
    });

    it('counts the seconds down after a hint and lets the student ask again at the end', async () => {
      const { fixture, askTutor } = await renderPanel();
      const user = userEvent.setup();

      // The first hint does not wait
      expect(hintButton().getAttribute('aria-disabled')).not.toBe('true');
      await user.click(hintButton());
      await fixture.whenStable();

      expect(hintButton().getAttribute('aria-disabled')).toBe('true');
      expect(screen.getByText('· 20 s')).toBeTruthy();
      // The name stays the same, and the wait is told once, to whoever reads the button
      expect(screen.getByRole('button', { name: 'Pedir pista' })).toBeTruthy();
      expect(
        screen.getByText('Espera un momento para probar la pista anterior antes de pedir otra.'),
      ).toBeTruthy();
      // The tooltip describes it too, so the note is one of its descriptions
      expect(hintButton().getAttribute('aria-describedby')).toContain('hint-wait-note');

      // It keeps the click, so pressing it meanwhile asks nothing
      await user.click(hintButton());
      expect(askTutor).toHaveBeenCalledTimes(1);

      seconds(5);
      fixture.detectChanges();
      expect(screen.getByText('· 15 s')).toBeTruthy();

      seconds(15);
      fixture.detectChanges();
      expect(hintButton().getAttribute('aria-disabled')).not.toBe('true');
      expect(screen.queryByText(/^· \d+ s$/)).toBeNull();
      expect(document.getElementById('hint-wait-note')).toBeNull();
      await user.click(hintButton());
      await fixture.whenStable();
      expect(askTutor).toHaveBeenCalledTimes(2);
    });

    it('waits too after the hint of an earlier visit, which is counted from when it was asked', async () => {
      const now = Date.now();
      await renderPanel({
        interactions: [
          interactionOf('hint', 'Mira el bucle.', {
            createdAt: new Date(now - 8_000).toISOString(),
          }),
        ],
      });

      expect(screen.getByText('· 12 s')).toBeTruthy();
    });

    it('does not make a question wait: only another hint does', async () => {
      const { fixture, askTutor } = await renderPanel();
      const user = userEvent.setup();
      await user.click(hintButton());
      await fixture.whenStable();

      await user.type(
        screen.getByRole('textbox', { name: 'Pregunta al tutor' }),
        '¿Por qué?{Enter}',
      );
      await fixture.whenStable();

      expect(askTutor).toHaveBeenCalledTimes(2);
      expect(askTutor.mock.calls[1][0].kind).toBe('question');
    });

    it('never makes a teacher wait in the preview, who tries the three levels in a row', async () => {
      const { fixture } = await renderPanel({ preview: true, role: 'teacher' });
      const user = userEvent.setup();
      await user.click(hintButton());
      await fixture.whenStable();

      expect(hintButton().getAttribute('aria-disabled')).not.toBe('true');
      expect(screen.queryByText(/^· \d+ s$/)).toBeNull();
    });
  });

  it('shows the tutor typing, then the answer as it arrives, and reads it aloud once complete', async () => {
    const rest = deferred<void>();
    const firstChunk = deferred<void>();
    const { fixture } = await renderPanel({
      ask: (request) =>
        (async function* () {
          await firstChunk.promise;
          yield* answer(request, 1, rest.promise);
        })(),
    });
    const live = document.querySelector('[aria-live="polite"]') as HTMLElement;

    await userEvent.setup().click(screen.getByRole('button', { name: 'Pedir pista' }));
    await fixture.whenStable();
    expect(screen.getByText('El tutor está escribiendo…')).toBeTruthy();
    expect(mascots()[0].classList).toContain('mascot-thinking');
    expect(screen.getByRole('button', { name: 'Pedir pista' }).getAttribute('aria-disabled')).toBe(
      'true',
    );

    firstChunk.resolve();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(within(conversation()).getByText(/Respuesta a hint/)).toBeTruthy();
    });
    expect(document.querySelector('[data-testid="tutor-caret"]')).toBeTruthy();
    expect(live.textContent?.trim()).toBe('');

    rest.resolve();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(document.querySelector('[data-testid="tutor-caret"]')).toBeNull();
    });
    expect(live.textContent?.trim()).toBe('Respuesta a hint, mira `total`.');
    expect(mascots()[0].classList).not.toContain('mascot-thinking');
  });

  it('sends a question with Intro, keeps a new line with Mayús + Intro, and empties the field', async () => {
    const { askTutor, fixture } = await renderPanel();
    const user = userEvent.setup();
    const field = screen.getByRole('textbox', { name: 'Pregunta al tutor' });
    const send = screen.getByRole('button', { name: 'Enviar la pregunta' });
    expect(send.getAttribute('aria-disabled')).toBe('true');

    await user.click(field);
    expect(mascots()[0].classList).toContain('mascot-chat');
    await user.type(field, '   {Enter}');
    expect(askTutor).not.toHaveBeenCalled();
    await user.clear(field);
    // Intro while an input method composes a character only confirms it
    await user.type(field, 'a');
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    expect(askTutor).not.toHaveBeenCalled();
    await user.clear(field);
    await user.type(field, '¿Qué hago{Shift>}{Enter}{/Shift}ahora?');
    expect((field as HTMLTextAreaElement).value).toBe('¿Qué hago\nahora?');
    await user.keyboard('{Enter}');
    await fixture.whenStable();

    expect(askTutor).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'question', message: '¿Qué hago\nahora?', channel: 'typed' }),
    );
    expect((field as HTMLTextAreaElement).value).toBe('');
    expect(document.activeElement).toBe(field);

    await user.click(conversation());
    expect(mascots()[0].classList).not.toContain('mascot-chat');
  });

  it('sends a question with its button', async () => {
    const { askTutor, fixture } = await renderPanel();
    const user = userEvent.setup();

    await user.type(screen.getByRole('textbox', { name: 'Pregunta al tutor' }), 'Hola');
    await user.click(screen.getByRole('button', { name: 'Enviar la pregunta' }));
    await fixture.whenStable();

    expect(askTutor).toHaveBeenCalledWith(expect.objectContaining({ message: 'Hola' }));
  });

  it('counts the characters near the limit, which the field does not let pass', async () => {
    const { fixture } = await renderPanel();
    const field = screen.getByRole('textbox', { name: 'Pregunta al tutor' }) as HTMLTextAreaElement;
    const user = userEvent.setup();

    await user.click(field);
    await user.paste('a'.repeat(399));
    await fixture.whenStable();
    expect(screen.queryByText(/\/500$/)).toBeNull();
    await user.paste('a'.repeat(102));
    await fixture.whenStable();

    expect(field.maxLength).toBe(MAX_QUESTION_LENGTH);
    expect(field.value).toHaveLength(MAX_QUESTION_LENGTH);
    expect(screen.getByText(`${MAX_QUESTION_LENGTH}/${MAX_QUESTION_LENGTH}`)).toBeTruthy();
  });

  it('says an answer did not arrive, keeping the question, and asks again on retry', async () => {
    let calls = 0;
    const { fixture } = await renderPanel({
      ask: (request) =>
        (async function* () {
          if (calls++ === 0) throw new DataError('network');
          yield* answer(request, 1);
        })(),
    });
    const user = userEvent.setup();

    await user.type(screen.getByRole('textbox', { name: 'Pregunta al tutor' }), '¿Y esto?{Enter}');
    await fixture.whenStable();

    expect(screen.getByRole('alert').textContent).toContain(
      'El tutor no ha podido responder. Comprueba la conexión e inténtalo de nuevo.',
    );
    expect(within(conversation()).getByText('¿Y esto?')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await fixture.whenStable();

    expect(screen.queryByRole('alert')).toBeNull();
    expect(within(conversation()).getByText(/Respuesta a question/)).toBeTruthy();
  });

  it('offers to sign in again when the conversation could not load because the session expired', async () => {
    const { fixture } = await renderPanel({
      history: () => Promise.reject(new DataError('unauthorized')),
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(screen.getByRole('alert').textContent).toContain(
        'No se ha podido cargar la conversación.',
      );
    });

    expect(screen.getByRole('button', { name: 'Volver a entrar' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('offers to sign in again when an answer failed because the session expired', async () => {
    const { fixture } = await renderPanel({
      ask: () => ({
        [Symbol.asyncIterator]: () => ({
          next: () => Promise.reject(new DataError('unauthorized')),
        }),
      }),
    });
    const user = userEvent.setup();

    await user.type(screen.getByRole('textbox', { name: 'Pregunta al tutor' }), '¿Y esto?{Enter}');
    await fixture.whenStable();

    expect(screen.getByRole('alert').textContent).toContain('Tu sesión ha caducado');
    expect(screen.getByRole('button', { name: 'Volver a entrar' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('says the exercise is no longer open, without offering to retry (403 of tutor)', async () => {
    const { fixture } = await renderPanel({
      ask: () => ({
        [Symbol.asyncIterator]: () => ({
          next: () => Promise.reject(new DataError('forbidden')),
        }),
      }),
    });
    const user = userEvent.setup();

    await user.type(screen.getByRole('textbox', { name: 'Pregunta al tutor' }), '¿Y esto?{Enter}');
    await fixture.whenStable();

    expect(screen.getByRole('alert').textContent).toContain('Este ejercicio ya no está abierto');
    expect(screen.queryByRole('button', { name: /Reintentar/ })).toBeNull();
  });

  it('shows the past conversation by day, with who says what', async () => {
    await renderPanel({
      interactions: [
        interactionOf('proactive', 'Te veo atascado', { createdAt: LONG_AGO }),
        interactionOf('question', 'Piensa en el bucle', {
          createdAt: LONG_AGO,
          studentMessage: '¿Qué falla en `sum([])`?',
        }),
        interactionOf('hint', 'Revisa el acumulador', { hintLevel: 2 }),
      ],
    });
    const chat = within(conversation());

    expect(chat.getByText('El tutor te escribe')).toBeTruthy();
    // The student's code shows as code too, as «Pregúntale al tutor» writes it (6.2d)
    expect(chat.getByText('sum([])').tagName).toBe('CODE');
    expect(chat.getByText('Hoy')).toBeTruthy();
    expect(chat.getAllByText(/2026/)).toHaveLength(1);
    expect(chat.getAllByText('Tú:')).toHaveLength(1);
    expect(chat.getAllByText('Tutor:')).toHaveLength(3);
    // The level reached comes from the hints of the attempt
    expect(screen.getByText('Pista nivel 2 de 3 · Concepto')).toBeTruthy();
    // With a conversation, the mascot moves to the header, and the greeting stays at the top
    // without it, so a short conversation does not leave the panel empty
    expect(mascots()).toHaveLength(1);
    const greeting = chat.getByText(/¡Hola/);
    expect(chat.getByText(/Pregúntame lo que necesites/)).toBeTruthy();
    expect(greeting.compareDocumentPosition(chat.getByText('Hoy'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('says when being stuck again got more help, and shows the skeleton as a block', async () => {
    await renderPanel({
      interactions: [
        interactionOf('question', '¿Qué palabra declara una función?', {
          studentMessage: 'No me acuerdo de cómo se empieza',
        }),
        interactionOf('question', 'Así empieza:\n```js\nfunction sum(numbers) {\n}\n```', {
          hintLevel: 2,
          studentMessage: 'Ni idea',
        }),
      ],
    });
    const chat = within(conversation());

    expect(chat.getAllByText(/Más ayuda/)).toHaveLength(1);
    expect(chat.getByText('Más ayuda · nivel 2')).toBeTruthy();
    expect(chat.getByRole('code').textContent).toBe('function sum(numbers) {\n}');
    expect(chat.getByRole('button', { name: 'Copiar' })).toBeTruthy();
    expect(screen.getByText('Pista nivel 2 de 3 · Concepto')).toBeTruthy();
  });

  it('only lets a submitted attempt read its conversation', async () => {
    await renderPanel({
      status: 'submitted',
      interactions: [interactionOf('hint', 'Revisa el acumulador')],
    });

    expect(screen.getByText('Revisa el acumulador')).toBeTruthy();
    expect(screen.getByText(/el tutor ya no da más pistas/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /pista/ })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('takes the focus to the question, ready to write', async () => {
    const { fixture } = await renderPanel();

    fixture.componentInstance.focusQuestion();

    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Pregunta al tutor' }));
  });

  it('takes the focus to the conversation of a submitted attempt, to read it', async () => {
    const { fixture } = await renderPanel({ status: 'submitted' });

    fixture.componentInstance.focusQuestion();

    expect(document.activeElement).toBe(conversation());
  });

  it('does not greet over the conversation of a submitted attempt, to read it', async () => {
    await renderPanel({
      status: 'submitted',
      interactions: [interactionOf('hint', 'Revisa el acumulador')],
    });

    expect(screen.getByText('Revisa el acumulador')).toBeTruthy();
    expect(screen.queryByText(/¡Hola/)).toBeNull();
  });

  it('says a submitted attempt had no help, without suggestions', async () => {
    await renderPanel({ status: 'submitted' });

    expect(screen.getByText('En este ejercicio no pediste ayuda al tutor.')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('shows the conversation loading, and retries when it could not load', async () => {
    const failure = deferred<void>();
    let calls = 0;
    const { fixture } = await renderPanel({
      history: async () => {
        calls++;
        if (calls === 1) {
          await failure.promise;
          throw new DataError('network');
        }
        return { attempt: attemptOf(), events: [], interactions: [] };
      },
      settle: false,
    });

    expect(conversation().getAttribute('aria-busy')).toBe('true');
    // The skeleton only shows after a short wait, so it never flickers
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(screen.getByText('Cargando la conversación…')).toBeTruthy();
    });

    failure.resolve();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(screen.getByRole('alert').textContent).toContain(
        'No se ha podido cargar la conversación.',
      );
    });

    await userEvent.setup().click(screen.getByRole('button', { name: 'Reintentar' }));
    await fixture.whenStable();
    expect(screen.getByText(/¡Hola/)).toBeTruthy();
  });

  it('shows what the tutor did under its answer, with the button and the undo (2.5e)', async () => {
    const settings = vi.fn((): unknown => ({
      changed: { theme: 'dark' },
      previous: { theme: 'light' },
    }));
    const open = vi.fn((): unknown => ({ opened: 'Suma' }));
    const { fixture } = await renderPanel({
      ask: () =>
        (async function* () {
          yield {
            type: 'meta',
            emotion: 'joy',
            intensity: 2,
            hintLevel: 1,
            actions: [
              { name: 'updateSettings', arguments: { theme: 'dark' } },
              { name: 'openExercise', arguments: { exercise: 'next' } },
            ],
          } satisfies TutorEvent;
          yield { type: 'delta', text: 'Hecho.' } satisfies TutorEvent;
          yield { type: 'done', interactionId: 'i1', silent: false } satisfies TutorEvent;
        })(),
    });
    const registry = TestBed.inject(ToolRegistry);
    registry.register(appTool(TUTOR_TOOL.updateSettings, settings), TestBed.inject(DestroyRef));
    registry.register(appTool(TUTOR_TOOL.openExercise, open), TestBed.inject(DestroyRef));
    const user = userEvent.setup();

    await TestBed.inject(TutorStore).ask('Modo oscuro y el siguiente', 'typed');
    await fixture.whenStable();

    const actions = screen.getByRole('list', { name: 'Lo que ha hecho el tutor' });
    expect(within(actions).getByText('Tema oscuro')).toBeTruthy();
    await user.click(within(actions).getByRole('button', { name: /Abrir el siguiente ejercicio/ }));
    expect(open).toHaveBeenCalled();

    await user.click(within(actions).getByRole('button', { name: 'Deshacer' }));
    expect(settings).toHaveBeenLastCalledWith({ theme: 'light' }, expect.anything());
    await fixture.whenStable();
    expect(within(actions).getByText('Ajustes como estaban')).toBeTruthy();
  });

  describe('what the tutor draws under its answer (7.4k4b)', () => {
    const COUNTS = {
      assigned: 4,
      passed: 2,
      submitted: 1,
      readyToSubmit: 1,
      toPass: 2,
      inProgress: 1,
      failing: 0,
      notStarted: 1,
    };

    /** An answer that draws the progress and suggests replies; the next ones, plain. */
    function drawing(request: TutorRequest) {
      return (async function* () {
        yield {
          type: 'meta',
          emotion: 'joy',
          intensity: 1,
          hintLevel: 1,
          actions:
            request.message === '¿Cuántos me quedan?'
              ? [
                  {
                    name: 'showData',
                    arguments: { query: 'getMyProgress', as: 'progress' },
                    data: { total: COUNTS, subjects: [] },
                  },
                  { name: 'suggestReplies', arguments: { replies: ['Ponme otro', 'Gracias'] } },
                ]
              : [],
        } satisfies TutorEvent;
        yield { type: 'delta', text: 'Te quedan dos.' } satisfies TutorEvent;
        yield { type: 'done', interactionId: 'i1', silent: false } satisfies TutorEvent;
      })();
    }

    it('draws the data and offers the replies under the last answer', async () => {
      const { askTutor, fixture } = await renderPanel({ ask: drawing });
      const user = userEvent.setup();

      await TestBed.inject(TutorStore).ask('¿Cuántos me quedan?', 'typed');
      await fixture.whenStable();

      const figure = within(conversation()).getByRole('figure', { name: 'Tu progreso' });
      expect(figure.textContent).toContain('2 de 4 superados');
      expect(screen.queryByRole('list', { name: 'Lo que ha hecho el tutor' })).toBeNull();
      const replies = screen.getByRole('list', { name: 'Respuestas sugeridas' });

      await user.click(within(replies).getByRole('button', { name: 'Ponme otro' }));
      await fixture.whenStable();
      expect(askTutor).toHaveBeenLastCalledWith(
        expect.objectContaining({ message: 'Ponme otro', channel: 'shortcut' }),
      );
      // The replies go with a newer answer; what was drawn stays with its own
      expect(screen.queryByRole('list', { name: 'Respuestas sugeridas' })).toBeNull();
      expect(within(conversation()).getByRole('figure', { name: 'Tu progreso' })).toBeTruthy();
    });

    it('offers no replies to a submitted attempt, which only reads', async () => {
      await renderPanel({
        status: 'submitted',
        interactions: [
          {
            ...interactionOf('question', 'Te quedan dos.'),
            actions: [
              { name: 'suggestReplies', arguments: { replies: ['Ponme otro', 'Gracias'] } },
            ],
          },
        ],
      });
      expect(screen.getByText('Te quedan dos.')).toBeTruthy();
      expect(screen.queryByRole('list', { name: 'Respuestas sugeridas' })).toBeNull();
    });
  });

  describe('«¿Te ha ayudado?» under each answer (7.4i4)', () => {
    const past = [
      interactionOf('hint', 'Mira el bucle.'),
      interactionOf('hint', 'Empieza el acumulador en 0.'),
    ];
    const thumbs = (name: string) => screen.getAllByRole('button', { name });

    it('asks under the last answer, and keeps the two thumbs under the earlier ones', async () => {
      await renderPanel({ interactions: past });

      expect(
        screen.getAllByRole('group', { name: '¿Te ha ayudado? Lo verá tu docente.' }),
      ).toHaveLength(2);
      expect(screen.getAllByText('¿Te ha ayudado?')).toHaveLength(1);
    });

    it('sends the thumb of the answer it is under', async () => {
      const { rateTutor, fixture } = await renderPanel({ interactions: past });

      await userEvent.click(thumbs('No me ha ayudado')[0]);
      await fixture.whenStable();

      expect(rateTutor).toHaveBeenCalledWith('i-Mira el bucle.', false);
      expect(thumbs('No me ha ayudado')[0].getAttribute('aria-pressed')).toBe('true');
    });

    it('offers to be told it another way once the student says it did not help', async () => {
      const { askTutor, fixture } = await renderPanel({ interactions: past });
      expect(screen.queryByRole('button', { name: 'Explícamelo de otra forma' })).toBeNull();

      await userEvent.click(thumbs('No me ha ayudado')[1]);
      await fixture.whenStable();
      await userEvent.click(screen.getByRole('button', { name: 'Explícamelo de otra forma' }));
      await fixture.whenStable();

      expect(askTutor).toHaveBeenLastCalledWith(
        expect.objectContaining({ message: 'Explícamelo de otra forma', channel: 'shortcut' }),
      );
    });

    it('says when the thumb could not be saved', async () => {
      const { fixture } = await renderPanel({
        interactions: past,
        rateAnswer: () => Promise.reject(new DataError('network')),
      });

      await userEvent.click(thumbs('Sí, me ha ayudado')[1]);
      await fixture.whenStable();

      expect(screen.getByRole('alert').textContent).toContain('No se pudo guardar');
      expect(thumbs('Sí, me ha ayudado')[1].getAttribute('aria-pressed')).toBe('false');
    });

    it('is a piece of the guided help, which explains what the thumb is for', async () => {
      await renderPanel({ interactions: past });

      const rating = screen.getAllByRole('group', {
        name: '¿Te ha ayudado? Lo verá tu docente.',
      })[0];
      expect(rating.closest('app-answer-rating')?.getAttribute('data-guide')).toBe('tutor-rating');
    });

    it('asks nothing in the try of the teacher, where nothing is kept (4.3e)', async () => {
      await renderPanel({ interactions: past, preview: true, role: 'teacher' });

      expect(
        screen.queryByRole('group', { name: '¿Te ha ayudado? Lo verá tu docente.' }),
      ).toBeNull();
    });
  });

  describe('voice', () => {
    const past = [
      interactionOf('question', 'Mira el bucle.', { studentMessage: '¿Qué hago?' }),
      interactionOf('hint', 'Empieza en cero.'),
    ];

    it('offers no «Escuchar» without the voice, with it off or without voices', async () => {
      await renderPanel({ interactions: past });
      expect(screen.queryByRole('button', { name: /Escuchar/ })).toBeNull();
      expect(screen.queryByRole('link', { name: /Escuchar/ })).toBeNull();
    });

    it('offers no «Escuchar» when the browser cannot speak the language', async () => {
      await renderPanel({ interactions: past, speaker: fakeSpeaker({ available: false }) });
      expect(screen.queryByRole('button', { name: /Escuchar/ })).toBeNull();
    });

    it('says an answer with «Escuchar», which turns into «Parar» and back', async () => {
      const speaker = fakeSpeaker();
      const { fixture } = await renderPanel({ interactions: past, speaker });
      const buttons = screen.getAllByRole('button', { name: 'Escuchar' });
      expect(buttons).toHaveLength(2);

      await userEvent.click(buttons[0]);
      fixture.detectChanges();
      expect(speaker.listen).toHaveBeenCalledWith('i-Mira el bucle.');
      const stop = screen.getByRole('button', { name: 'Parar' });
      expect(stop).toBe(buttons[0]);
      expect(document.querySelector('app-mascot')?.classList).toContain('mascot-speaking');

      expect(screen.getByRole('button', { name: 'El tutor está hablando. Parar' })).toBeTruthy();

      await userEvent.click(stop);
      fixture.detectChanges();
      expect(speaker.stop).toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: /El tutor está hablando/ })).toBeNull();
    });

    it('highlights the sentence the voice says, only in the answer it says (7.4n7a)', async () => {
      const speaker = fakeSpeaker();
      const { fixture } = await renderPanel({ interactions: past, speaker });
      const highlighted = () =>
        [...document.querySelectorAll('[data-answer] .bg-tertiary')].map(
          (each) => each.textContent,
        );
      expect(highlighted()).toEqual([]);

      speaker.listen('i-Empieza en cero.');
      speaker.said.set(['Empieza en cero.']);
      fixture.detectChanges();
      expect(highlighted()).toEqual(['Empieza en cero.']);

      speaker.stop();
      fixture.detectChanges();
      expect(highlighted()).toEqual([]);
    });

    it('silences the tutor from the header, wherever the answer is', async () => {
      const speaker = fakeSpeaker();
      const { fixture } = await renderPanel({ interactions: past, speaker });
      speaker.listen('i-Empieza en cero.');
      fixture.detectChanges();
      await userEvent.click(screen.getByRole('button', { name: 'El tutor está hablando. Parar' }));
      fixture.detectChanges();
      expect(speaker.stop).toHaveBeenCalled();
      expect(screen.getAllByRole('button', { name: 'Escuchar' })).toHaveLength(2);
      expect(screen.getAllByRole('button', { name: 'Escuchar' })).toHaveLength(2);
    });

    it('offers «Escuchar» only under a whole answer', async () => {
      const rest = deferred<void>();
      const { fixture } = await renderPanel({
        speaker: fakeSpeaker(),
        settle: false,
        ask: (request) => answer(request, 1, rest.promise),
      });
      await fixture.whenStable();
      await userEvent.click(screen.getByRole('button', { name: /pista/ }));
      fixture.detectChanges();
      expect(screen.queryByRole('button', { name: 'Escuchar' })).toBeNull();
      rest.resolve();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(screen.getByRole('button', { name: 'Escuchar' })).toBeTruthy();
      });
    });
  });

  describe('the quick choice of the voice (7.4m)', () => {
    // One without a region, as some browsers give them
    const jorge = { id: 'jorge', name: 'Jorge', lang: 'es' };
    const lucia = { id: 'lucia', name: 'Lucía', lang: 'es-MX' };

    afterEach(() => localStorage.clear());

    /** The panel with the voice on and its voices loaded. */
    async function renderVoiced(setup: Setup = {}, voices = [jorge, lucia]) {
      const speech = new FakeSpeechService();
      speech.voiceList = voices;
      const view = await renderPanel({ speaker: fakeSpeaker(), speech, ...setup });
      await vi.waitFor(() => {
        view.fixture.detectChanges();
        expect(TestBed.inject(StudentVoice).voices()).toHaveLength(voices.length);
      });
      return { ...view, speech };
    }

    async function openVoices(): Promise<void> {
      await userEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
      await userEvent.click(await screen.findByRole('menuitem', { name: /Voz del tutor/ }));
    }

    it('offers the voices in the menu, before the first turn, the tutor’s checked', async () => {
      await renderVoiced();
      await openVoices();

      const voices = await screen.findAllByRole('menuitemradio');
      expect(voices.map((item) => item.textContent?.trim())).toEqual([
        expect.stringMatching(/Jorge$/),
        expect.stringContaining('Lucía · México'),
      ]);
      expect(voices.map((item) => item.getAttribute('aria-checked'))).toEqual(['true', 'false']);
      expect(
        screen.getByRole('menuitem', { name: /Más ajustes de voz/ }).getAttribute('href'),
      ).toBe(APP_PATHS.student.settings);
      // Nothing to do with a conversation that has not started
      expect(screen.queryByRole('menuitem', { name: /Copiar la conversación/ })).toBeNull();
    });

    it('changes the voice and says the sample with it', async () => {
      const { speech } = await renderVoiced();
      await openVoices();
      await userEvent.click(await screen.findByRole('menuitemradio', { name: /Lucía/ }));

      expect(TestBed.inject(SettingsStore).tutorVoice()).toBe('lucia');
      expect(speech.spoken.at(-1)?.options.voiceId).toBe('lucia');
    });

    it('does not cut what already sounds to say the sample', async () => {
      const speaker = fakeSpeaker();
      const call = fakeCall();
      const { speech, fixture } = await renderVoiced({ speaker, call });
      speaker.listen('i-1');
      fixture.detectChanges();
      await openVoices();
      await userEvent.click(await screen.findByRole('menuitemradio', { name: /Lucía/ }));
      expect(TestBed.inject(SettingsStore).tutorVoice()).toBe('lucia');
      speaker.stop();
      call.state.set('listening');
      fixture.detectChanges();
      await openVoices();
      await userEvent.click(await screen.findByRole('menuitemradio', { name: /Jorge/ }));

      expect(TestBed.inject(SettingsStore).tutorVoice()).toBe('jorge');
      expect(speech.spoken).toEqual([]);
    });

    it('offers no choice with a single voice', async () => {
      await renderVoiced({}, [jorge]);
      expect(screen.queryByRole('button', { name: 'Más opciones' })).toBeNull();
    });

    it('offers no choice in a teacher’s try, which has no voice', async () => {
      await renderVoiced({ preview: true });
      expect(screen.queryByRole('button', { name: 'Más opciones' })).toBeNull();
    });

    it('offers no choice where the tutor cannot speak', async () => {
      await renderVoiced({ speaker: undefined });
      expect(screen.queryByRole('button', { name: 'Más opciones' })).toBeNull();
    });
  });

  describe('call', () => {
    const past = [interactionOf('question', 'Mira el bucle.', { studentMessage: '¿Qué hago?' })];

    // The voice turned on for one of them must not reach the others
    afterEach(() => localStorage.clear());

    const jorge = { id: 'jorge', name: 'Jorge', lang: 'es-ES' };

    /** The panel with the voice on and ready, where the call starts at once (7.4i6). */
    async function renderCalling(options: Setup & { place?: RecognitionPlace } = {}) {
      const { place = 'device', ...setup } = options;
      const speech = new FakeSpeechService();
      speech.voiceList = [jorge];
      speech.place = place;
      const view = await renderPanel({ speaker: fakeSpeaker(), speech, ...setup });
      await vi.waitFor(() => {
        view.fixture.detectChanges();
        expect(TestBed.inject(StudentVoice).callReadiness()).toBe('ready');
      });
      return { ...view, speech };
    }

    function callButton(): HTMLElement {
      return screen.getByRole('button', { name: /Llamar al tutor|En llamada/ });
    }

    function callCard(): HTMLElement | null {
      return screen.queryByRole('group', { name: 'Llamada con el tutor' });
    }

    it('offers «Llamar al tutor» only where the call can be made', async () => {
      await renderPanel({ call: fakeCall({ canOffer: false }), speaker: fakeSpeaker() });
      expect(screen.queryByRole('button', { name: 'Llamar al tutor' })).toBeNull();
    });

    it.each([
      ['no-recognition', 'Tu navegador no reconoce la voz.'],
      ['no-voice', 'Tu navegador no tiene una voz en este idioma.'],
    ] as const)(
      'shows «Llamar al tutor» struck through and disabled where the browser cannot: %s (D-163)',
      async (reason, why) => {
        const call = fakeCall({ canOffer: false });
        call.unsupported.set(reason);
        const { fixture } = await renderPanel({ call, speaker: fakeSpeaker() });
        const button = callButton();
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.textContent).toContain('phone_disabled');
        fireEvent.mouseEnter(button);
        fixture.detectChanges();
        await vi.waitFor(() => expect(document.body.textContent).toContain(why));
        fireEvent.click(button);
        expect(call.ring).not.toHaveBeenCalled();
        expect(call.start).not.toHaveBeenCalled();
      },
    );

    it("has no call in the teacher's preview", async () => {
      await renderPanel();
      expect(screen.queryByRole('button', { name: 'Llamar al tutor' })).toBeNull();
    });

    it('calls, shows the card and keeps «En llamada» disabled but reachable', async () => {
      const call = fakeCall();
      const { fixture } = await renderCalling({ interactions: past, call, speaker: fakeSpeaker() });
      expect(mascots()).toHaveLength(1);
      await userEvent.click(callButton());
      fixture.detectChanges();

      // It rings while it gets ready, and VoiceCall stops it on connecting (7.4n7a)
      expect(call.ring).toHaveBeenCalledOnce();
      expect(call.start).toHaveBeenCalledOnce();
      expect(callCard()).toBeTruthy();
      expect(callButton().getAttribute('aria-label')).toBe('En llamada');
      expect(callButton().getAttribute('aria-disabled')).toBe('true');
      fireEvent.click(callButton());
      expect(call.start).toHaveBeenCalledOnce();
      // The mascot goes down to the card, as the face of the tutor
      expect(mascots()).toHaveLength(1);
      // The microphone is still closed: it rings (7.4g2)
      expect(within(callCard()!).getByText('Llamando…')).toBeTruthy();
      expect(mascots()[0].classList).toContain('mascot-chat');
    });

    it('shows only the face of the card while the chat is empty', async () => {
      const call = fakeCall();
      call.state.set('thinking');
      await renderCalling({ call, speaker: fakeSpeaker() });
      expect(mascots()).toHaveLength(1);
      expect(mascots()[0].classList).toContain('mascot-thinking');
    });

    it('moves the mascot with each state of the call', async () => {
      const call = fakeCall();
      const speaker = fakeSpeaker();
      const { fixture } = await renderCalling({ interactions: past, call, speaker });
      const moods: Partial<Record<CallState, string>> = {
        hearing: 'mascot-chat',
        thinking: 'mascot-thinking',
        speaking: 'mascot-speaking',
      };
      for (const [state, mood] of Object.entries(moods)) {
        call.state.set(state as CallState);
        fixture.detectChanges();
        expect(mascots()[0].classList).toContain(mood);
      }
      call.state.set('standby');
      fixture.detectChanges();
      expect(mascots()[0].className).not.toMatch(/mascot-(chat|thinking|speaking)/);
    });

    it('shows «Hablando» only in the card while in a call', async () => {
      const call = fakeCall();
      const speaker = fakeSpeaker();
      const { fixture } = await renderCalling({ interactions: past, call, speaker });
      call.state.set('speaking');
      speaker.listen('i-Mira el bucle.');
      speaker.saying.set('Mira el bucle.');
      fixture.detectChanges();
      expect(screen.queryByRole('button', { name: /El tutor está hablando/ })).toBeNull();
      expect(within(callCard()!).getByText('Mira el bucle.')).toBeTruthy();
      await userEvent.click(screen.getByRole('button', { name: 'Interrumpir' }));
      expect(call.interrupt).toHaveBeenCalledOnce();
    });

    it('pauses and keeps talking from the card', async () => {
      const call = fakeCall();
      const { fixture } = await renderCalling({ call, speaker: fakeSpeaker() });
      call.state.set('listening');
      fixture.detectChanges();
      await userEvent.click(screen.getByRole('button', { name: 'Pausar' }));
      fixture.detectChanges();
      expect(call.hold).toHaveBeenCalledOnce();
      await userEvent.click(screen.getByRole('button', { name: 'Seguir hablando' }));
      expect(call.resume).toHaveBeenCalledOnce();
    });

    it('leaves what was said in the field with «Corregir», with the focus', async () => {
      const call = fakeCall();
      const { fixture } = await renderCalling({ call, speaker: fakeSpeaker() });
      call.state.set('hearing');
      call.heard.set('por qué falla');
      fixture.detectChanges();
      await userEvent.click(screen.getByRole('button', { name: 'Corregir' }));
      fixture.detectChanges();
      const field = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Pregunta al tutor' });
      expect(field.value).toBe('Por qué falla');
      expect(document.activeElement).toBe(field);
    });

    it('gives the focus back to «Llamar al tutor» on hanging up', async () => {
      const call = fakeCall();
      const { fixture } = await renderCalling({ call, speaker: fakeSpeaker() });
      await userEvent.click(callButton());
      fixture.detectChanges();
      await userEvent.click(screen.getByRole('button', { name: 'Colgar' }));
      await fixture.whenStable();
      expect(call.hangUp).toHaveBeenCalledOnce();
      expect(callCard()).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Llamar al tutor' }));
    });

    it('moves no focus when the state changes', async () => {
      const call = fakeCall();
      const { fixture } = await renderCalling({ call, speaker: fakeSpeaker() });
      await userEvent.click(callButton());
      fixture.detectChanges();
      const field = screen.getByRole('textbox', { name: 'Pregunta al tutor' });
      field.focus();
      for (const state of ['hearing', 'thinking', 'speaking', 'standby'] as const) {
        call.state.set(state);
        fixture.detectChanges();
        expect(document.activeElement).toBe(field);
      }
    });

    it('says where the audio goes before the first call', async () => {
      const call = fakeCall();
      const { fixture } = await renderCalling({ call, place: 'server' });
      await userEvent.click(callButton());
      fixture.detectChanges();
      expect(call.start).not.toHaveBeenCalled();
      // The notice is read in silence
      expect(call.ring).toHaveBeenCalledOnce();
      expect(call.stopRinging).toHaveBeenCalledOnce();
      await userEvent.click(screen.getByRole('button', { name: 'Entendido' }));
      fixture.detectChanges();
      expect(call.start).toHaveBeenCalledOnce();
      expect(TestBed.inject(SettingsStore).audioNoticeSeen()).toBe(true);
      expect(screen.queryByRole('button', { name: 'Entendido' })).toBeNull();
    });

    it('recognises on this device from the notice, and calls without it (7.4m)', async () => {
      const call = fakeCall();
      const { fixture, speech } = await renderCalling({ call, place: 'downloadable' });
      await userEvent.click(callButton());
      fixture.detectChanges();
      await userEvent.click(screen.getByRole('button', { name: /Reconocer en este equipo/ }));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(call.start).toHaveBeenCalledOnce();
      });
      expect(speech.installs).toEqual(['es']);
      // The audio no longer leaves the device: there was nothing to remember
      expect(TestBed.inject(SettingsStore).audioNoticeSeen()).toBe(false);
      expect(screen.queryByRole('button', { name: 'Entendido' })).toBeNull();
    });

    describe('with the voice off (7.4i6)', () => {
      const note =
        'He activado la voz del tutor. Puedes desactivarla en Ajustes › Hablar con el tutor por voz.';
      const voiceSetting = () => localStorage.getItem(settingKey('voice', 'student-1'));

      async function renderOff({ place = 'device' as RecognitionPlace, voices = [jorge] } = {}) {
        const speech = new FakeSpeechService();
        speech.voiceList = voices;
        speech.place = place;
        const call = fakeCall();
        const view = await renderPanel({ call, speaker: fakeSpeaker(), speech, voice: false });
        return { ...view, call, speech };
      }

      async function alerted(view: Awaited<ReturnType<typeof renderOff>>) {
        await vi.waitFor(() => {
          view.fixture.detectChanges();
          expect(screen.queryByRole('alert')).toBeTruthy();
        });
      }

      it('offers «Llamar al tutor» and turns the voice on to call, saying so', async () => {
        const view = await renderOff();
        expect(voiceSetting()).toBe('false');
        expect(callButton().getAttribute('aria-busy')).toBe('false');

        fireEvent.click(callButton());
        view.fixture.detectChanges();
        expect(voiceSetting()).toBe('true');
        expect(callButton().getAttribute('aria-busy')).toBe('true');
        expect(callButton().getAttribute('aria-disabled')).toBe('true');
        expect(view.call.start).not.toHaveBeenCalled();

        await vi.waitFor(() => expect(view.call.start).toHaveBeenCalledOnce());
        view.fixture.detectChanges();
        expect(screen.getByText(note)).toBeTruthy();
        expect(callButton().getAttribute('aria-busy')).toBe('false');
      });

      it('does not call twice when pressed again while it prepares', async () => {
        const view = await renderOff();
        fireEvent.click(callButton());
        fireEvent.click(callButton());
        await vi.waitFor(() => expect(view.call.start).toHaveBeenCalled());
        expect(view.call.start).toHaveBeenCalledOnce();
      });

      it('tells where the audio goes before the call, and takes the note away on hanging up', async () => {
        const view = await renderOff({ place: 'server' });
        fireEvent.click(callButton());
        await vi.waitFor(() => {
          view.fixture.detectChanges();
          expect(screen.getByRole('button', { name: 'Entendido' })).toBeTruthy();
        });
        expect(view.call.start).not.toHaveBeenCalled();

        await userEvent.click(screen.getByRole('button', { name: 'Entendido' }));
        view.fixture.detectChanges();
        expect(view.call.start).toHaveBeenCalledOnce();
        expect(screen.getByText(note)).toBeTruthy();

        await userEvent.click(screen.getByRole('button', { name: 'Colgar' }));
        view.fixture.detectChanges();
        expect(screen.queryByText(note)).toBeNull();
      });

      it('goes back to off, and says why, when the browser has no voice of the language', async () => {
        const view = await renderOff({ voices: [{ id: 'alex', name: 'Alex', lang: 'en-US' }] });
        fireEvent.click(callButton());
        await alerted(view);

        expect(screen.getByRole('alert').textContent).toContain(
          'Tu navegador no tiene una voz en este idioma, así que no puedo llamarte.',
        );
        expect(voiceSetting()).toBe('false');
        expect(view.call.start).not.toHaveBeenCalled();
        expect(screen.queryByText(note)).toBeNull();
      });

      it('goes back to off, and says so, when the browser cannot recognise', async () => {
        const view = await renderOff({ place: 'none' });
        fireEvent.click(callButton());
        await alerted(view);

        expect(screen.getByRole('alert').textContent).toContain(
          'El reconocimiento de voz no está disponible ahora',
        );
        expect(voiceSetting()).toBe('false');
        expect(view.call.start).not.toHaveBeenCalled();
        // The ring that started with the press stops (7.4n7a)
        expect(view.call.stopRinging).toHaveBeenCalledOnce();
      });

      it('takes the notice away when the student tries again', async () => {
        const view = await renderOff({ voices: [] });
        fireEvent.click(callButton());
        await alerted(view);

        view.speech.voiceList = [jorge];
        fireEvent.click(callButton());
        view.fixture.detectChanges();
        expect(screen.queryByRole('alert')).toBeNull();
        await vi.waitFor(() => expect(view.call.start).toHaveBeenCalledOnce());
      });
    });

    it('says why a call ended by itself', async () => {
      const call = fakeCall();
      const { fixture } = await renderPanel({ call, speaker: fakeSpeaker() });
      call.notice.set('unstable');
      fixture.detectChanges();
      expect(screen.getByRole('alert').textContent).toContain(
        'La llamada se ha cortado: el micrófono se cierra solo.',
      );
      call.notice.set('no-microphone');
      fixture.detectChanges();
      expect(screen.getByRole('alert').textContent).toContain('No consigo usar el micrófono.');
    });
  });
});

/** Opens «Más opciones» and chooses one of its entries. */
async function chooseMore(name: string): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
  await userEvent.click(await screen.findByRole('menuitem', { name }));
}

describe('TutorPanel, the answers as notes (6.1c and 1.7)', () => {
  const exercise = SEED.exercises[2];
  const said = [
    interactionOf('question', 'Mira el bucle.', { studentMessage: '¿Por dónde empiezo?' }),
  ];

  afterEach(() => vi.restoreAllMocks());

  it('downloads the conversation, once there is an answer, headed by the exercise', async () => {
    let saved: Blob | undefined;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(
      (blob) => ((saved = blob as Blob), 'blob:x'),
    );
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    await renderPanel({ exercise, interactions: said });

    await chooseMore('Descargar la conversación');

    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toMatch(/^tutor-.+-\d{4}-\d{2}-\d{2}\.txt$/);
    const text = await saved?.text();
    expect(text).toContain(`Ejercicio: ${exercise.title}`);
    expect(text).toContain('Tú: ¿Por dónde empiezo?');
    expect(text).toContain('Tutor (pista nivel 1 de 3): Mira el bucle.');
  });

  it('offers nothing to do with the conversation before its first turn', async () => {
    await renderPanel({ exercise });

    expect(screen.queryByRole('button', { name: 'Más opciones' })).toBeNull();
  });

  it('copies the whole conversation as it is seen, and says so (7.4k5)', async () => {
    const copy = vi.fn<(text: string) => boolean>(() => true);
    await renderPanel({ exercise, interactions: said, copy });
    const snackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

    await chooseMore('Copiar la conversación');

    const [text] = copy.mock.calls[0];
    expect(text).toContain(`Ejercicio: ${exercise.title}`);
    expect(text).toContain('Tú: ¿Por dónde empiezo?');
    expect(text).toContain('Tutor (pista nivel 1 de 3): Mira el bucle.');
    expect(snackBar).toHaveBeenCalledWith('Conversación copiada.');
  });

  it('says when the conversation could not be copied', async () => {
    await renderPanel({ interactions: said, copy: () => false });
    const snackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

    await chooseMore('Copiar la conversación');

    expect(snackBar).toHaveBeenCalledWith('No se ha podido copiar la conversación.');
    // Without the exercise, nothing to download
    await userEvent.keyboard('{Escape}');
  });

  it('sends a report with what the dialog lists, and thanks for it (7.4k5)', async () => {
    const { reportTutor } = await renderPanel({ exercise, interactions: said });
    const snackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

    await chooseMore('Informar de un problema');
    const dialog = await screen.findByRole('dialog', { name: 'Informar de un problema' });
    expect(within(dialog).getByText(/El ejercicio \(«.+»\) y tu intento/)).toBeTruthy();
    await userEvent.type(within(dialog).getByRole('textbox', { name: '¿Qué ha pasado?' }), 'Raro');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const sent = reportTutor.mock.calls[0][0] as TutorReportDraft;
    expect(sent).toMatchObject({
      conversation: 'exercise',
      attemptId: 'a1',
      comment: 'Raro',
      language: 'es',
      appVersion: APP_VERSION,
      browser: navigator.userAgent,
    });
    expect(sent.turns.map((turn) => turn.answer)).toEqual(['Mira el bucle.']);
    expect(snackBar).toHaveBeenCalledWith('Informe enviado. ¡Gracias!');
  });

  it('sends nothing when the dialog is cancelled', async () => {
    const { reportTutor } = await renderPanel({ interactions: said });
    const snackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

    await chooseMore('Informar de un problema');
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(reportTutor).not.toHaveBeenCalled();
    expect(snackBar).not.toHaveBeenCalled();
  });

  it('lets a teacher trying the exercise copy, but not report (D-145)', async () => {
    await renderPanel({ interactions: said, role: 'teacher' });

    await userEvent.click(screen.getByRole('button', { name: 'Más opciones' }));

    expect(await screen.findByRole('menuitem', { name: 'Copiar la conversación' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Informar de un problema' })).toBeNull();
  });

  it('copies an answer, says so for a moment and then offers it again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const copy = vi.fn(() => true);
    const { fixture } = await renderPanel({ interactions: said, copy });

    fireEvent.click(screen.getByRole('button', { name: 'Copiar la respuesta' }));
    fixture.detectChanges();
    expect(copy).toHaveBeenCalledExactlyOnceWith('Mira el bucle.');
    expect(screen.getByRole('button', { name: 'Copiada' })).toBeTruthy();
    expect(screen.getByText('Respuesta copiada')).toBeTruthy();

    vi.advanceTimersByTime(2_000);
    fixture.detectChanges();
    expect(screen.getByRole('button', { name: 'Copiar la respuesta' })).toBeTruthy();
    vi.useRealTimers();
  });

  it('says nothing when the browser could not copy', async () => {
    const { fixture } = await renderPanel({ interactions: said, copy: () => false });

    fireEvent.click(screen.getByRole('button', { name: 'Copiar la respuesta' }));
    fixture.detectChanges();

    expect(screen.queryByRole('button', { name: 'Copiada' })).toBeNull();
  });
});

describe('TutorPanel, a whole answer taller than the conversation (D-125)', () => {
  /** Sets the layout jsdom does not compute. */
  function layOut(element: Element, sizes: Record<string, unknown>): void {
    for (const [name, value] of Object.entries(sizes)) {
      Object.defineProperty(element, name, { configurable: true, writable: true, value });
    }
  }

  /**
   * Asks for a hint and, while its answer arrives, lays the conversation and the answer out as
   * `layout` says, then lets the answer end: what the conversation scrolled to.
   */
  async function scrollOnceWhole(layout: (list: HTMLElement, answer: HTMLElement) => void) {
    const rest = deferred<void>();
    const { fixture } = await renderPanel({ ask: (request) => answer(request, 1, rest.promise) });

    await userEvent.setup().click(screen.getByRole('button', { name: 'Pedir pista' }));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(within(conversation()).getByText(/Respuesta a hint/)).toBeTruthy();
    });
    const answerColumn = document.querySelector('[data-answer]') as HTMLElement;
    layout(conversation(), answerColumn);

    rest.resolve();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(document.querySelector('[data-testid="tutor-caret"]')).toBeNull();
    });
    return conversation().scrollTop;
  }

  it('shows the start of an answer that ends below it, from its turn down', async () => {
    const scrolled = await scrollOnceWhole((list, answerColumn) => {
      layOut(list, { clientHeight: 100, scrollTop: 0 });
      // The column of the answer sits 20 px down its turn, which starts 270 px over the bottom
      const turn = document.createElement('div');
      layOut(turn, { offsetTop: -270, offsetParent: list });
      layOut(answerColumn, { offsetTop: 20, offsetParent: turn });
    });

    expect(scrolled).toBe(-250);
  });

  it('brings a new answer into sight while the student reads above', async () => {
    const scrolled = await scrollOnceWhole((list, answerColumn) => {
      layOut(list, { clientHeight: 100, scrollTop: -400 });
      layOut(answerColumn, { offsetTop: -50 });
    });

    expect(scrolled).toBe(-50);
  });

  it('leaves the conversation where it is when the start of the answer is in sight', async () => {
    const scrolled = await scrollOnceWhole((list, answerColumn) => {
      layOut(list, { clientHeight: 300, scrollTop: 0 });
      layOut(answerColumn, { offsetTop: 50 });
    });

    expect(scrolled).toBe(0);
  });
});
