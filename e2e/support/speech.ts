import { expect, type Page } from '@playwright/test';

/** A voice as `speechSynthesis.getVoices()` gives it. */
export interface FakeVoice {
  readonly name: string;
  readonly lang: string;
  readonly localService: boolean;
}

/**
 * Where the fake recognition transcribes: what `SpeechRecognition.available()` answers for the
 * language, or `none` for a browser without `SpeechRecognition`.
 */
export type FakeRecognition = 'available' | 'downloadable' | 'unavailable' | 'none';

/**
 * Spanish voices as a Mac with Chrome lists them: a natural one, a plain one, a robotic one and a
 * joke one, so the settings have a voice marked and some behind «Ver todas las voces».
 */
export const SPANISH_VOICES: readonly FakeVoice[] = [
  { name: 'Mónica', lang: 'es-ES', localService: true },
  { name: 'Google español', lang: 'es-ES', localService: false },
  { name: 'Eddy (español (España))', lang: 'es-ES', localService: true },
  { name: 'Bells', lang: 'es-ES', localService: true },
];

/** What the page said and heard, read with `speechLog()`. */
export interface SpeechLog {
  /** Every sentence it was asked to say, in order. */
  readonly spoken: readonly string[];
  /** Whether a sentence is being said now. */
  readonly speaking: boolean;
  /** The languages the microphone was opened in, one each time. */
  readonly listens: readonly string[];
  /** Whether a microphone is open now: what `hear()` says reaches the app only then. */
  readonly listening: boolean;
  /** The languages whose recognition pack was downloaded. */
  readonly installs: readonly string[];
}

/** The fake state inside the page, on `window.__fakeSpeech`. */
interface FakeSpeechState extends SpeechLog {
  finish(): void;
  hear(text: string, final: boolean): void;
  endListening(error?: string): void;
}

declare global {
  interface Window {
    __fakeSpeech: FakeSpeechState;
  }
}

/**
 * Replaces the browser's speech synthesis and recognition with fakes before the app loads, so the
 * voice can be tested without sound, without a microphone and the same on every machine (the
 * headless Chromium of Playwright has no voices, and crashes when it speaks). A sentence goes on
 * until `finishSpeaking()` or until the app cancels it; the microphone hears what `hear()` says.
 * It must run before the first `page.goto()`.
 */
export async function fakeSpeech(
  page: Page,
  {
    voices = SPANISH_VOICES,
    recognition = 'unavailable',
  }: { voices?: readonly FakeVoice[]; recognition?: FakeRecognition } = {},
): Promise<void> {
  await page.addInitScript(
    ({ voices, recognition }) => {
      const spoken: string[] = [];
      const listens: string[] = [];
      const installs: string[] = [];
      let place = recognition;
      let current: FakeUtterance | null = null;
      let microphone: FakeRecognitionInstance | null = null;
      /** The recognition service of the browser: one microphone open at a time. */
      const microphones = {
        open(instance: FakeRecognitionInstance) {
          microphone = instance;
        },
        close(instance: FakeRecognitionInstance): boolean {
          if (microphone !== instance) return false;
          microphone = null;
          return true;
        },
      };

      class FakeUtterance {
        voice: unknown = null;
        lang = '';
        rate = 1;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((event: { error: string }) => void) | null = null;
        constructor(readonly text: string) {}
      }

      const synthesisVoices = voices.map((voice) => ({
        ...voice,
        voiceURI: voice.name,
        default: false,
      }));
      const synthesis = new EventTarget() as EventTarget & Record<string, unknown>;
      Object.assign(synthesis, {
        getVoices: () => synthesisVoices,
        speak(utterance: FakeUtterance) {
          current?.onerror?.({ error: 'interrupted' });
          current = utterance;
          spoken.push(utterance.text);
          setTimeout(() => utterance.onstart?.());
        },
        cancel() {
          const utterance = current;
          current = null;
          utterance?.onerror?.({ error: 'canceled' });
        },
      });
      Object.defineProperty(window, 'speechSynthesis', { value: synthesis, configurable: true });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        value: FakeUtterance,
        configurable: true,
      });

      interface FakeRecognitionInstance {
        lang: string;
        onresult: ((event: unknown) => void) | null;
        onerror: ((event: { error: string }) => void) | null;
        onend: (() => void) | null;
      }

      class FakeSpeechRecognition implements FakeRecognitionInstance {
        lang = '';
        continuous = false;
        interimResults = false;
        processLocally = false;
        onresult: ((event: unknown) => void) | null = null;
        onerror: ((event: { error: string }) => void) | null = null;
        onend: (() => void) | null = null;

        static available(): Promise<string> {
          return Promise.resolve(place);
        }

        static install({ langs }: { langs: string[] }): Promise<boolean> {
          installs.push(...langs);
          place = 'available';
          return Promise.resolve(true);
        }

        start(): void {
          listens.push(this.lang);
          microphones.open(this);
        }

        abort(): void {
          if (!microphones.close(this)) return;
          this.onerror?.({ error: 'aborted' });
          this.onend?.();
        }

        stop(): void {
          this.abort();
        }
      }

      for (const name of ['SpeechRecognition', 'webkitSpeechRecognition']) {
        Object.defineProperty(window, name, {
          value: recognition === 'none' ? undefined : FakeSpeechRecognition,
          configurable: true,
        });
      }

      window.__fakeSpeech = {
        get spoken() {
          return [...spoken];
        },
        get speaking() {
          return current !== null;
        },
        get listens() {
          return [...listens];
        },
        get listening() {
          return microphone !== null;
        },
        get installs() {
          return [...installs];
        },
        finish() {
          const utterance = current;
          current = null;
          utterance?.onend?.();
        },
        hear(text: string, final: boolean) {
          const result = Object.assign([{ transcript: text }], { isFinal: final });
          microphone?.onresult?.({ resultIndex: 0, results: [result] });
        },
        endListening(error?: string) {
          const listening = microphone;
          microphone = null;
          if (error) listening?.onerror?.({ error });
          listening?.onend?.();
        },
      };
    },
    { voices, recognition },
  );
}

/** What the page said and heard so far. */
export function speechLog(page: Page): Promise<SpeechLog> {
  return page.evaluate(() => {
    const { spoken, speaking, listens, listening, installs } = window.__fakeSpeech;
    return { spoken, speaking, listens, listening, installs };
  });
}

/** Ends the sentence being said, as the voice would when it reaches its end. */
export function finishSpeaking(page: Page): Promise<void> {
  return page.evaluate(() => window.__fakeSpeech.finish());
}

/** The microphone hears `text`: still understanding, or `final`. */
export function hear(page: Page, text: string, { final = true } = {}): Promise<void> {
  return page.evaluate(({ text, final }) => window.__fakeSpeech.hear(text, final), {
    text,
    final,
  });
}

/** The recognition ends by itself: in silence, or with an error code of the Web Speech API. */
export function endListening(page: Page, error?: string): Promise<void> {
  return page.evaluate((error) => window.__fakeSpeech.endListening(error), error);
}

/** The card of the call, with its state, what it understands or says, and its buttons. */
export function callCard(page: Page) {
  return page.getByRole('group', { name: 'Llamada con el tutor' });
}

/** The state the card names, in the line by its icon. */
export function callState(page: Page, state: string) {
  return callCard(page).getByText(state, { exact: true });
}

/**
 * Ends every sentence the tutor is saying, until the call listens again: «Te escucho», which the
 * card says only with the microphone open (7.4g2). While it rings and greets it says «Llamando…».
 */
export async function finishTalking(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      if ((await speechLog(page)).speaking) await finishSpeaking(page);
      return callState(page, 'Te escucho').isVisible();
    })
    .toBe(true);
}
