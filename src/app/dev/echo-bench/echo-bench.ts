import { DOCUMENT, inject, Service } from '@angular/core';

import { deadTrack, ignoresAudioTrack, readsAudioTrack } from '../../core/speech/reads-audio-track';
import {
  type RecognitionApi,
  recognitionOf,
  type RecognitionWindow,
} from '../../core/speech/speech-recognition-api';
import { ECHO_CANCELLED_AUDIO } from '../../core/speech/web-speech-service';
import { createVoiceOnset, levelDb, SILENT_DB } from '../../core/speech/voice-onset';

/**
 * How a trial opens the microphone (7.4n7b): as the call did until now (the recognition opens it),
 * or by `getUserMedia` and `start(audioTrack)` without echo cancellation, with the browser's own
 * (`true`) and with that of all the system's audio (`'all'`), as the call does now.
 */
export type BenchMode = 'recognition' | 'raw' | 'cancelled' | 'all';

/** What a trial measured. */
export interface BenchResult {
  readonly mode: BenchMode;
  /** All the recognition transcribed while the tutor spoke and just after. */
  readonly transcript: string;
  /** The level of the microphone before the tutor speaks, and while it speaks; null without a track. */
  readonly silenceDb: number | null;
  readonly speakingDb: number | null;
  /**
   * Whether the detector of the voice by its level (Edge, D-164) heard one while the tutor spoke:
   * with echo cancellation and in silence it must not; speaking over the tutor, it must.
   */
  readonly voiceDetected: boolean | null;
  /** How long `getUserMedia` took to open the microphone; null without it. */
  readonly openMs: number | null;
  /** Why the trial could not run. */
  readonly error: string | null;
}

/** The timing of a trial. */
export const BENCH_TIMES = {
  /** The microphone listens to the room alone first, to know its level in silence. */
  silenceMs: 1_500,
  /** After the tutor, for the recognition to give what it was still understanding. */
  tailMs: 1_500,
  /** How often the level is sampled. */
  sampleMs: 50,
  /** The longest wait for the recognition to end once stopped. */
  endMs: 2_000,
} as const;

/** The constraints of each mode that opens the microphone itself. */
const CONSTRAINTS: Readonly<Record<Exclude<BenchMode, 'recognition'>, MediaTrackConstraints>> = {
  raw: { ...ECHO_CANCELLED_AUDIO.page, echoCancellation: false },
  cancelled: ECHO_CANCELLED_AUDIO.page,
  all: ECHO_CANCELLED_AUDIO.system,
};

/** The language the bench listens in: its sentences are in Spanish. */
const BENCH_LANG = 'es-ES';

/**
 * The bench of the echo cancellation (7.4n7b, /dev/eco): in each trial, the recognition listens
 * while the tutor speaks through the speakers, and the microphone's level is sampled. The only
 * class of the bench that touches the microphone, the recognition and Web Audio.
 */
@Service({ autoProvided: false })
export class EchoBench {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly Recognition = recognitionOf(this.window);

  /** The recognition listens to a track it is given: the modes with `getUserMedia` can run. */
  readonly readsTracks = readsAudioTrack(
    (this.window as RecognitionWindow | null | undefined)?.SpeechRecognition,
    deadTrack(this.window?.document),
  );
  /**
   * The call hands it a track: not in Edge, which takes it and transcribes nothing (D-164). The
   * bench still tries its modes there, to see whether a new version changes it.
   */
  readonly callUsesTracks = this.readsTracks && !ignoresAudioTrack(this.window?.navigator);
  /** The standard recognition, not only the prefixed one. */
  readonly standardRecognition = Boolean(
    (this.window as RecognitionWindow | null | undefined)?.SpeechRecognition,
  );
  readonly userAgent = this.window?.navigator?.userAgent ?? '';

  /** The modes this browser can try. */
  readonly modes: readonly BenchMode[] = this.readsTracks
    ? ['recognition', 'raw', 'cancelled', 'all']
    : ['recognition'];

  /** One trial: listens in silence, while the tutor speaks (`speak`) and a moment after it. */
  async trial(mode: BenchMode, speak: () => Promise<unknown>): Promise<BenchResult> {
    const Recognition = this.Recognition;
    const failed = (error: string): BenchResult => ({
      mode,
      transcript: '',
      silenceDb: null,
      speakingDb: null,
      voiceDetected: null,
      openMs: null,
      error,
    });
    if (!Recognition) return failed('Sin reconocimiento de voz');

    let stream: MediaStream | undefined;
    let openMs: number | null = null;
    if (mode !== 'recognition') {
      const opened = performance.now();
      try {
        stream = await this.window?.navigator?.mediaDevices?.getUserMedia({
          audio: CONSTRAINTS[mode],
        });
      } catch (error) {
        return failed(nameOf(error));
      }
      if (!stream) return failed('Sin getUserMedia');
      openMs = Math.round(performance.now() - opened);
    }
    const meter = stream ? this.meter(stream) : undefined;

    const recognition = new Recognition();
    const heard = listenTo(recognition);
    try {
      const track = stream?.getAudioTracks()[0];
      if (track) recognition.start(track);
      else recognition.start();
    } catch (error) {
      meter?.close();
      stopAll(stream);
      return failed(nameOf(error));
    }

    await wait(BENCH_TIMES.silenceMs);
    const silenceDb = meter?.take().level ?? null;
    await speak();
    const speaking = meter?.take();
    await wait(BENCH_TIMES.tailMs);
    recognition.stop();
    await Promise.race([heard.ended, wait(BENCH_TIMES.endMs)]);
    meter?.close();
    stopAll(stream);
    return {
      mode,
      transcript: heard.text(),
      silenceDb,
      speakingDb: speaking?.level ?? null,
      voiceDetected: speaking?.voiced ?? null,
      openMs,
      error: heard.error(),
    };
  }

  /**
   * Samples the level of a stream; `take()` gives the level since the last one, and whether the
   * detector of the call heard a voice meanwhile.
   */
  private meter(stream: MediaStream): {
    take(): { level: number; voiced: boolean };
    close(): void;
  } {
    const Context = this.window?.AudioContext;
    if (!Context)
      return { take: () => ({ level: SILENT_DB, voiced: false }), close: () => undefined };
    const context = new Context();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const buffer = new Float32Array(analyser.fftSize);
    const onset = createVoiceOnset();
    let squares = 0;
    let count = 0;
    let voiced = false;
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(buffer);
      for (const sample of buffer) squares += sample * sample;
      count += buffer.length;
      if (onset(levelDb(buffer), Date.now())) voiced = true;
    }, BENCH_TIMES.sampleMs);
    return {
      take: () => {
        // The level of all the samples since the last take, as one sample of that power
        const level = levelDb(new Float32Array(count ? [Math.sqrt(squares / count)] : []));
        const heard = voiced;
        squares = 0;
        count = 0;
        voiced = false;
        return { level, voiced: heard };
      },
      close: () => {
        clearInterval(timer);
        void context.close();
      },
    };
  }
}

/** The errors of the recognition that are not a failure: it heard nothing, or it was stopped. */
const NOT_FAILURES: readonly string[] = ['no-speech', 'aborted'];

/**
 * All the recognition transcribes (the final sentences and what it is still understanding), and
 * the error it ended with, if any.
 */
function listenTo(recognition: RecognitionApi): {
  text(): string;
  error(): string | null;
  ended: Promise<void>;
} {
  recognition.lang = BENCH_LANG;
  recognition.continuous = true;
  recognition.interimResults = true;
  let fixed: string[] = [];
  let understanding = '';
  let failure: string | null = null;
  recognition.onresult = (event) => {
    understanding = '';
    const finals: string[] = [];
    for (const result of event.results) {
      const text = result[0]?.transcript.trim() ?? '';
      if (result.isFinal) finals.push(text);
      else understanding += ` ${text}`;
    }
    fixed = finals;
  };
  const ended = new Promise<void>((resolve) => {
    recognition.onend = () => resolve();
    recognition.onerror = (event) => {
      if (!NOT_FAILURES.includes(event.error)) failure = event.error;
      resolve();
    };
  });
  return {
    text: () => [...fixed, understanding.trim()].filter(Boolean).join(' '),
    error: () => failure,
    ended,
  };
}

/** The name of an error: a `DOMException` is not an `Error` everywhere. */
function nameOf(error: unknown): string {
  return (error as { name?: string } | null)?.name ?? String(error);
}

function stopAll(stream: MediaStream | undefined): void {
  for (const track of stream?.getTracks() ?? []) track.stop();
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
