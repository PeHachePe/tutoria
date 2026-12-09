import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { AuthStore } from '../../../auth/auth-store';
import { AuthService } from '../../../data/auth-service';
import { FakeAuthService } from '../../../auth/auth-testing';
import { SpeechLoader } from '../../../core/speech/speech-loader';
import type { RecognitionPlace } from '../../../core/speech/speech-service';
import { FakeSpeechService, provideFakeSpeech } from '../../../core/speech/speech-testing';
import { settingKey } from '../../settings/settings-store';
import { StudentVoice } from '../../settings/student-voice';
import { TutorSpeaker } from '../tutor-speaker';
import { TutorStore } from '../tutor-store';
import { VoiceCall } from '../voice-call';
import { MAX_QUESTION_LENGTH } from './question-limit';
import { DICTATION_SILENCE_MS, TutorComposer } from './tutor-composer';

interface Setup {
  voice?: boolean;
  place?: RecognitionPlace;
  noticeSeen?: boolean;
  /** False, as in the teacher's preview. */
  speaker?: boolean;
  /** Whether a call with the tutor is on; null without the call. */
  inCall?: boolean | null;
  /** The code is longer than the server takes (2.10). */
  codeTooLong?: boolean;
  /** Floating, without the help of the keys (7.4h3). */
  compact?: boolean;
  /** Whether the browser has speech recognition at all (7.4i6). */
  supported?: boolean;
  /** The code of the speech cannot be downloaded (7.4i6). */
  offline?: boolean;
}

async function renderComposer({
  voice = true,
  place = 'device',
  noticeSeen = false,
  speaker = true,
  inCall = false,
  codeTooLong = false,
  compact = false,
  supported = true,
  offline = false,
}: Setup = {}) {
  localStorage.setItem(settingKey('voice', 'u1'), String(voice));
  localStorage.setItem(settingKey('audioNoticeSeen', 'u1'), String(noticeSeen));
  const fake = new FakeSpeechService();
  fake.place = place;
  const ask = vi.fn(() => Promise.resolve());
  const draft = signal('');
  // As the store: once dictated, until the field is emptied (7.4i1)
  const dictated = signal(false);
  const setDraft = vi.fn((text: string, isDictated = false) => {
    draft.set(text);
    if (text.trim() === '') dictated.set(false);
    else if (isDictated) dictated.set(true);
  });
  const draftChannel = computed(() => (dictated() ? 'dictated' : 'typed'));
  const stopSpeaking = vi.fn();
  const view = await render(TutorComposer, {
    inputs: { compact },
    providers: [
      { provide: AuthStore, useValue: { userId: signal('u1') } },
      { provide: AuthService, useValue: new FakeAuthService() },
      {
        provide: TutorStore,
        useValue: {
          canAsk: signal(!codeTooLong),
          codeTooLong: signal(codeTooLong),
          ask,
          draft,
          setDraft,
          draftChannel,
        },
      },
      provideFakeSpeech(fake),
      supported && !offline
        ? []
        : {
            provide: SpeechLoader,
            useValue: {
              load: () => (offline ? Promise.reject(new Error('offline')) : Promise.resolve(fake)),
              recognitionSupported: supported,
            },
          },
      speaker ? [{ provide: TutorSpeaker, useValue: { stop: stopSpeaking } }] : [],
      speaker && inCall !== null
        ? [{ provide: VoiceCall, useValue: { active: signal(inCall) } }]
        : [],
    ],
  });
  if (voice && place !== 'none' && speaker && !offline) {
    // «Dictar» is in sight before the browser says where it listens: a press then would wait for it
    await vi.waitFor(() => {
      view.fixture.detectChanges();
      expect(dictateButton()).toBeTruthy();
      expect(TestBed.inject(StudentVoice).recognition()).toBeDefined();
    });
  } else {
    await view.fixture.whenStable();
  }
  return { ...view, fake, ask, draft, stopSpeaking };
}

function dictateButton(): HTMLElement | null {
  return screen.queryByRole('button', { name: 'Dictar' });
}

function field(): HTMLTextAreaElement {
  return screen.getByRole('textbox', { name: 'Pregunta al tutor' });
}

async function startDictating(view: Awaited<ReturnType<typeof renderComposer>>) {
  fireEvent.click(dictateButton() as HTMLElement);
  view.fixture.detectChanges();
  await view.fixture.whenStable();
}

/** The microphone hears, and the field shows it. */
function hear(view: Awaited<ReturnType<typeof renderComposer>>, text: string, final = true) {
  view.fake.hear(text, final);
  view.fixture.detectChanges();
}

describe('TutorComposer, dictating', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  it("offers no «Dictar» in the teacher's preview", async () => {
    await renderComposer({ speaker: false });
    expect(dictateButton()).toBeNull();
    expect(screen.getByRole('button', { name: 'Enviar la pregunta' })).toBeTruthy();
  });

  it.each([
    ['in a browser without recognition', { voice: false, supported: false }],
    ['when the browser says it cannot recognise', { place: 'none' as const }],
  ])('shows «Dictar» struck through and disabled, with why, %s (D-163)', async (_, setup) => {
    const view = await renderComposer(setup);
    const button = dictateButton() as HTMLElement;
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.textContent).toContain('mic_off');
    // Reachable with the keyboard, and its tooltip says why
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.mouseEnter(button);
    view.fixture.detectChanges();
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('Tu navegador no reconoce la voz.'),
    );
    fireEvent.click(button);
    view.fixture.detectChanges();
    expect(view.fake.listening).toBe(false);
  });

  describe('with the voice off (7.4i6)', () => {
    type View = Awaited<ReturnType<typeof renderComposer>>;
    const voiceSetting = () => localStorage.getItem(settingKey('voice', 'u1'));
    const note =
      'He activado la voz del tutor. Puedes desactivarla en Ajustes › Hablar con el tutor por voz.';

    function press(view: View) {
      fireEvent.click(dictateButton() as HTMLElement);
      view.fixture.detectChanges();
    }

    async function listening(view: View) {
      await vi.waitFor(() => {
        view.fixture.detectChanges();
        expect(view.fake.listening).toBe(true);
      });
    }

    async function alerted(view: View) {
      await vi.waitFor(() => {
        view.fixture.detectChanges();
        expect(screen.queryByRole('alert')).toBeTruthy();
      });
    }

    it('offers «Dictar», enabled, without turning the voice on', async () => {
      await renderComposer({ voice: false });
      expect(dictateButton()).toBeTruthy();
      expect(dictateButton()?.hasAttribute('aria-disabled')).toBe(false);
      expect(dictateButton()?.getAttribute('aria-busy')).toBe('false');
      expect(voiceSetting()).toBe('false');
    });

    it('turns the voice on, says so and dictates, busy until the browser is ready', async () => {
      const view = await renderComposer({ voice: false, place: 'device' });
      press(view);

      expect(voiceSetting()).toBe('true');
      expect(dictateButton()?.getAttribute('aria-busy')).toBe('true');
      expect(dictateButton()?.getAttribute('aria-disabled')).toBe('true');
      expect(screen.getByRole('status').textContent).toContain(note);

      await listening(view);
      expect(dictateButton()?.getAttribute('aria-busy')).toBe('false');
      expect(dictateButton()?.getAttribute('aria-pressed')).toBe('true');
      expect(screen.getByRole('status').textContent).toContain(note);
      expect(document.activeElement).toBe(field());
    });

    it('does not start twice when pressed again while it prepares', async () => {
      const view = await renderComposer({ voice: false });
      press(view);
      press(view);
      await view.fixture.whenStable();
      await listening(view);
      expect(view.fake.listens).toHaveLength(1);
    });

    it('tells where the audio goes first, and dictates after «Entendido»', async () => {
      const view = await renderComposer({ voice: false, place: 'server' });
      press(view);
      await vi.waitFor(() => {
        view.fixture.detectChanges();
        expect(screen.getByRole('button', { name: 'Entendido' })).toBeTruthy();
      });
      expect(view.fake.listening).toBe(false);
      expect(voiceSetting()).toBe('true');

      await userEvent.click(screen.getByRole('button', { name: 'Entendido' }));
      view.fixture.detectChanges();
      expect(view.fake.listening).toBe(true);
    });

    it.each(['stops', 'types', 'sends'] as const)(
      'takes the note away when the student %s',
      async (action) => {
        const view = await renderComposer({ voice: false });
        press(view);
        await listening(view);
        hear(view, 'hola');
        expect(screen.getByText(note)).toBeTruthy();

        if (action === 'stops') fireEvent.click(dictateButton() as HTMLElement);
        else if (action === 'types') await userEvent.type(field(), 'x');
        else await userEvent.click(screen.getByRole('button', { name: 'Enviar la pregunta' }));
        view.fixture.detectChanges();
        expect(screen.queryByText(note)).toBeNull();
      },
    );

    it('goes back to off and says so when the browser turns out not to recognise', async () => {
      const view = await renderComposer({ voice: false, place: 'none' });
      press(view);
      await alerted(view);

      expect(screen.getByRole('alert').textContent).toContain(
        'El reconocimiento de voz no está disponible ahora',
      );
      expect(voiceSetting()).toBe('false');
      expect(screen.queryByText(note)).toBeNull();
      expect(view.fake.listening).toBe(false);
    });

    it('goes back to off and says so when the code of the voice cannot be downloaded', async () => {
      const view = await renderComposer({ voice: false, offline: true });
      await userEvent.type(field(), 'Mi duda');
      press(view);
      await alerted(view);

      expect(voiceSetting()).toBe('false');
      expect(field().value).toBe('Mi duda');
      expect(dictateButton()?.getAttribute('aria-busy')).toBe('false');
    });

    it('leaves the voice on, as it was, when it was on and its code is not there', async () => {
      const view = await renderComposer({ voice: true, offline: true });
      await vi.waitFor(() =>
        expect(TestBed.inject(StudentVoice).dictationReadiness()).toBe('failed'),
      );
      press(view);
      await alerted(view);
      expect(voiceSetting()).toBe('true');
      expect(screen.queryByText(note)).toBeNull();
    });

    it('does not say it turned the voice on when it was already on', async () => {
      const view = await renderComposer({ voice: true, place: 'device' });
      press(view);
      await listening(view);
      expect(screen.queryByText(note)).toBeNull();
    });
  });

  it('starts listening, says so once and keeps the focus in the field', async () => {
    const view = await renderComposer();
    await userEvent.click(dictateButton() as HTMLElement);
    view.fixture.detectChanges();

    expect(view.fake.listening).toBe(true);
    expect(dictateButton()?.getAttribute('aria-pressed')).toBe('true');
    // Material's hints are a polite live region: it is said once, when the microphone opens
    expect(screen.getByText('Te escucho…').closest('[aria-live="polite"]')).toBeTruthy();
    expect(screen.queryByText(/Intro para enviar/)).toBeNull();
    expect(document.activeElement).toBe(field());
    expect(view.stopSpeaking).toHaveBeenCalled();
  });

  it('replaces what it is understanding, keeps what is final, after what was written', async () => {
    const view = await renderComposer();
    await userEvent.type(field(), 'Tengo una duda.');
    await startDictating(view);

    hear(view, 'no', false);
    expect(field().value).toBe('Tengo una duda. No');
    hear(view, 'no entiendo', false);
    expect(field().value).toBe('Tengo una duda. No entiendo');
    hear(view, 'no entiendo el bucle');
    hear(view, '¿por qué', false);
    expect(field().value).toBe('Tengo una duda. No entiendo el bucle ¿por qué');
    hear(view, '¿por qué empieza en uno?');
    expect(field().value).toBe('Tengo una duda. No entiendo el bucle ¿por qué empieza en uno?');
    expect(view.ask).not.toHaveBeenCalled();
  });

  it('cuts it at the longest question', async () => {
    const view = await renderComposer();
    await startDictating(view);
    hear(view, 'a'.repeat(MAX_QUESTION_LENGTH + 20));
    expect(field().value).toHaveLength(MAX_QUESTION_LENGTH);
  });

  it('stops with the button, keeping what it was understanding', async () => {
    const view = await renderComposer();
    await startDictating(view);
    hear(view, 'casi', false);
    fireEvent.click(dictateButton() as HTMLElement);
    view.fixture.detectChanges();

    expect(view.fake.listening).toBe(false);
    expect(dictateButton()?.getAttribute('aria-pressed')).toBe('false');
    expect(field().value).toBe('Casi');
    expect(screen.getByText(/Intro para enviar/)).toBeTruthy();
  });

  it('leaves out the help of the keys while floating, for the conversation to get its height', async () => {
    await renderComposer({ compact: true, voice: false });

    expect(screen.queryByText(/Intro para enviar/)).toBeNull();
  });

  it('stops with Esc without it reaching the floating tutor, which Esc folds', async () => {
    const view = await renderComposer();
    const fold = vi.fn();
    view.fixture.nativeElement.addEventListener('keydown', fold);
    await startDictating(view);

    fireEvent.keyDown(field(), { key: 'Escape' });
    expect(view.fake.listening).toBe(false);
    expect(fold).not.toHaveBeenCalled();

    fireEvent.keyDown(field(), { key: 'Escape' });
    expect(fold).toHaveBeenCalledOnce();
  });

  it('stops when the student types, which takes over', async () => {
    const view = await renderComposer();
    await startDictating(view);
    hear(view, 'hola');
    await userEvent.type(field(), '!');
    expect(view.fake.listening).toBe(false);
    expect(field().value).toBe('Hola!');
  });

  it('stops when the question is sent, and sends only then', async () => {
    const view = await renderComposer();
    await startDictating(view);
    hear(view, '¿qué hago?');
    expect(view.ask).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Enviar la pregunta' }));
    expect(view.fake.listening).toBe(false);
    expect(view.ask).toHaveBeenCalledWith('¿Qué hago?', 'dictated');
    expect(field().value).toBe('');
  });

  it('stops after a silence, which each result starts again', async () => {
    vi.useFakeTimers();
    const view = await renderComposer();
    await startDictating(view);
    vi.advanceTimersByTime(DICTATION_SILENCE_MS - 1);
    hear(view, 'uno', false);
    vi.advanceTimersByTime(DICTATION_SILENCE_MS - 1);
    expect(view.fake.listening).toBe(true);
    vi.advanceTimersByTime(1);
    expect(view.fake.listening).toBe(false);
  });

  it('stops when the tab is hidden', async () => {
    const view = await renderComposer();
    await startDictating(view);
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(view.fake.listening).toBe(true);
    state.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(view.fake.listening).toBe(false);
    state.mockRestore();
  });

  it('stays as it was when the microphone cannot open', async () => {
    const view = await renderComposer();
    vi.spyOn(TestBed.inject(StudentVoice), 'listen').mockReturnValue(null);
    await startDictating(view);
    expect(dictateButton()?.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('stops when the field goes away', async () => {
    const view = await renderComposer();
    await startDictating(view);
    view.fixture.destroy();
    expect(view.fake.listening).toBe(false);
  });

  const nothingHeard = 'No he entendido nada. Prueba otra vez o escribe tu pregunta.';

  it('says it understood nothing when the silence ends a dictation that gave no text', async () => {
    vi.useFakeTimers();
    const view = await renderComposer();
    await startDictating(view);
    vi.advanceTimersByTime(DICTATION_SILENCE_MS);
    view.fixture.detectChanges();

    expect(view.fake.listening).toBe(false);
    expect(screen.getByRole('status').textContent).toContain(nothingHeard);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says it understood nothing when the browser ends with nothing heard', async () => {
    const view = await renderComposer();
    await startDictating(view);
    view.fake.endListening('silence');
    await view.fixture.whenStable();
    view.fixture.detectChanges();
    expect(screen.getByRole('status').textContent).toContain(nothingHeard);
  });

  it('says nothing of it when the student stops, or when something was understood', async () => {
    vi.useFakeTimers();
    const view = await renderComposer();
    await startDictating(view);
    fireEvent.click(dictateButton() as HTMLElement);
    view.fixture.detectChanges();
    expect(screen.queryByText(nothingHeard)).toBeNull();

    await startDictating(view);
    hear(view, 'hola', false);
    vi.advanceTimersByTime(DICTATION_SILENCE_MS);
    view.fixture.detectChanges();
    expect(screen.queryByText(nothingHeard)).toBeNull();
  });

  it('takes the notice away when the student types or dictates again', async () => {
    const view = await renderComposer();
    for (const retry of ['type', 'dictate'] as const) {
      await startDictating(view);
      view.fake.endListening('silence');
      await view.fixture.whenStable();
      view.fixture.detectChanges();
      expect(screen.getByText(nothingHeard)).toBeTruthy();

      if (retry === 'type') await userEvent.type(field(), 'x');
      else await startDictating(view);
      view.fixture.detectChanges();
      expect(screen.queryByText(nothingHeard)).toBeNull();
      if (retry === 'dictate') view.fake.endListening('stopped');
    }
  });

  it('ends without a word when the browser hears nothing more', async () => {
    const view = await renderComposer();
    await startDictating(view);
    hear(view, 'a medias', false);
    view.fake.endListening('silence');
    await view.fixture.whenStable();
    view.fixture.detectChanges();
    expect(dictateButton()?.getAttribute('aria-pressed')).toBe('false');
    expect(field().value).toBe('A medias');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['not-allowed', 'No tengo permiso para usar el micrófono'],
    ['no-microphone', 'No consigo usar el micrófono'],
    ['service-unavailable', 'El reconocimiento de voz no está disponible ahora'],
    ['language-not-supported', 'Tu navegador no reconoce la voz en español'],
  ] as const)('says what failed with %s, keeping what was written', async (error, text) => {
    const view = await renderComposer();
    await userEvent.type(field(), 'Mi duda');
    await startDictating(view);
    view.fake.endListening(error);
    await view.fixture.whenStable();
    view.fixture.detectChanges();

    expect(screen.getByRole('alert').textContent).toContain(text);
    expect(field().value).toBe('Mi duda');
    expect(dictateButton()?.getAttribute('aria-pressed')).toBe('false');
  });

  it('clears the error when the student types or dictates again', async () => {
    const view = await renderComposer();
    for (const retry of ['type', 'dictate'] as const) {
      await startDictating(view);
      view.fake.endListening('no-microphone');
      await view.fixture.whenStable();
      view.fixture.detectChanges();
      expect(screen.getByRole('alert')).toBeTruthy();

      if (retry === 'type') await userEvent.type(field(), 'x');
      else await startDictating(view);
      view.fixture.detectChanges();
      expect(screen.queryByRole('alert')).toBeNull();
    }
  });

  it('tells where the audio goes the first time, and listens only after «Entendido»', async () => {
    const view = await renderComposer({ place: 'server' });
    await startDictating(view);
    expect(view.fake.listening).toBe(false);
    expect(screen.getByRole('status').textContent).toContain('TutorIA no lo graba');

    await userEvent.click(screen.getByRole('button', { name: 'Entendido' }));
    view.fixture.detectChanges();
    expect(view.fake.listening).toBe(true);
    expect(screen.queryByRole('status')).toBeNull();
    expect(localStorage.getItem(settingKey('audioNoticeSeen', 'u1'))).toBe('true');
    expect(document.activeElement).toBe(field());

    await startDictating(view);
    await startDictating(view);
    expect(screen.queryByRole('status')).toBeNull();
    expect(view.fake.listening).toBe(true);
  });

  it('recognises on this device from the notice, and dictates without it (7.4m)', async () => {
    const view = await renderComposer({ place: 'downloadable' });
    await startDictating(view);
    expect(view.fake.listening).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: /Reconocer en este equipo/ }));
    await vi.waitFor(() => {
      view.fixture.detectChanges();
      expect(view.fake.listening).toBe(true);
    });
    expect(view.fake.installs).toEqual(['es']);
    expect(screen.queryByRole('button', { name: 'Entendido' })).toBeNull();
    // The audio no longer leaves the device: there was nothing to remember
    expect(localStorage.getItem(settingKey('audioNoticeSeen', 'u1'))).not.toBe('true');
    expect(document.activeElement).toBe(field());
  });

  it.each([
    ['it transcribes on the device', { place: 'device' as const }],
    ['the notice was seen', { place: 'server' as const, noticeSeen: true }],
  ])('tells nothing when %s', async (_, setup) => {
    const view = await renderComposer(setup);
    await startDictating(view);
    expect(view.fake.listening).toBe(true);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('offers «Dictar» without the call', async () => {
    await renderComposer({ inCall: null });
    expect(dictateButton()?.hasAttribute('aria-disabled')).toBe(false);
  });

  it('leaves «Dictar» disabled, but reachable, during a call, which uses the microphone', async () => {
    const view = await renderComposer({ inCall: true });
    const dictate = dictateButton() as HTMLElement;
    expect(dictate.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(dictate);
    view.fixture.detectChanges();
    expect(view.fake.listening).toBe(false);
  });

  it('puts what was said in a call after what is written, as a dictation, with «Corregir»', async () => {
    const view = await renderComposer();
    await userEvent.type(field(), 'Una duda.');
    view.fixture.componentInstance.insert('por qué falla');
    view.fixture.detectChanges();
    expect(field().value).toBe('Una duda. Por qué falla');

    await userEvent.click(screen.getByRole('button', { name: 'Enviar la pregunta' }));
    expect(view.ask).toHaveBeenCalledWith('Una duda. Por qué falla', 'dictated');
  });

  describe('the question half written, kept in the store (2.7)', () => {
    it('follows what is written, emptied and sent', async () => {
      const view = await renderComposer({ voice: false });

      await userEvent.type(field(), 'Una');
      expect(view.draft()).toBe('Una');
      await userEvent.clear(field());
      expect(view.draft()).toBe('');

      await userEvent.type(field(), '¿Y ahora?{Enter}');
      expect(view.ask).toHaveBeenCalledWith('¿Y ahora?', 'typed');
      expect(view.draft()).toBe('');
    });

    it('follows what is dictated, or put there from a call', async () => {
      const view = await renderComposer();
      await startDictating(view);

      hear(view, 'por qué');
      expect(view.draft()).toBe('Por qué');

      view.fixture.componentInstance.insert('falla');
      expect(view.draft()).toBe('Por qué falla');
    });

    it('comes back with the field, after folding or moving the tutor', async () => {
      const view = await renderComposer({ voice: false });
      await userEvent.type(field(), 'Una duda');
      view.fixture.destroy();

      const again = TestBed.createComponent(TutorComposer);
      again.detectChanges();

      expect(view.draft()).toBe('Una duda');
      expect(screen.getByRole('textbox', { name: 'Pregunta al tutor' })).toHaveProperty(
        'value',
        'Una duda',
      );
    });
  });
});

describe('TutorComposer with the code too long (7.2b)', () => {
  it('says why the tutor cannot read it, instead of failing when asked', async () => {
    await renderComposer({ voice: false, codeTooLong: true });

    expect(screen.getByRole('status').textContent).toContain(
      'El tutor solo lee código de hasta 50.000 caracteres: acórtalo para preguntarle.',
    );
    expect(
      screen.getByRole('button', { name: 'Enviar la pregunta' }).getAttribute('aria-disabled'),
    ).toBe('true');
  });

  it('says nothing while the code fits', async () => {
    await renderComposer({ voice: false });

    expect(screen.queryByText(/El tutor solo lee código/)).toBeNull();
  });
});
