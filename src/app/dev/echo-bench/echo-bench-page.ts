import {
  Component,
  computed,
  DOCUMENT,
  inject,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';

import { SpeechLoader } from '../../core/speech/speech-loader';
import type { SpeechVoice } from '../../core/speech/speech-service';
import { type BenchMode, type BenchResult, EchoBench } from './echo-bench';
import { wordsHeard } from './echo-measures';

/** What the tutor says in each trial: two sentences of an answer, some ten seconds. */
export const TUTOR_SENTENCE =
  'Fíjate en qué devuelve la función cuando el bucle termina sin encontrar el valor. Prueba a ' +
  'recorrer el vector con un ejemplo pequeño y apunta en un papel qué vale cada variable.';

/** What the student says over the tutor, if they choose to. */
export const STUDENT_SENTENCE = '¿Puedes darme otra pista sobre el último caso?';

/** The name of each mode, in the page and in the table it copies. */
export const MODE_NAMES: Readonly<Record<BenchMode, string>> = {
  recognition: 'Micrófono del reconocimiento (antes del 7.4n7b)',
  raw: 'getUserMedia sin cancelación',
  cancelled: 'Cancelación del navegador (true: la llamada con voz de red)',
  all: 'Cancelación de todo el sistema («all»: la llamada con voz del sistema)',
};

/** A trial with what it is about: the voice and whether the student spoke over the tutor. */
interface Trial {
  readonly result: BenchResult;
  readonly voice: string;
  readonly talkedOver: boolean;
}

/** A trial as the table shows it. */
interface Row {
  readonly mode: string;
  readonly tutor: string;
  readonly student: string;
  readonly silence: string;
  readonly speaking: string;
  readonly voice: string;
  readonly open: string;
  readonly transcript: string;
}

function percent(share: number): string {
  return `${Math.round(share * 100)} %`;
}

function db(level: number | null): string {
  return level === null ? '—' : `${Math.round(level)} dB`;
}

function row({ result, talkedOver }: Trial): Row {
  return {
    mode: MODE_NAMES[result.mode],
    tutor: result.error ? '—' : percent(wordsHeard(TUTOR_SENTENCE, result.transcript)),
    student:
      result.error || !talkedOver ? '—' : percent(wordsHeard(STUDENT_SENTENCE, result.transcript)),
    silence: db(result.silenceDb),
    speaking: db(result.speakingDb),
    voice: result.voiceDetected === null ? '—' : result.voiceDetected ? 'sí' : 'no',
    open: result.openMs === null ? '—' : `${result.openMs} ms`,
    transcript: result.error ? `Error: ${result.error}` : result.transcript || '(nada)',
  };
}

/** A voice as the list names it: by the network, they are played apart from the system's. */
function voiceName(voice: SpeechVoice): string {
  return `${voice.name} · ${voice.local === false ? 'de red' : 'del sistema'}`;
}

/**
 * The bench of the echo cancellation (7.4n7b): without headphones, it measures in each way of
 * opening the microphone how much of the tutor's voice the recognition hears, and whether the
 * student's still gets through. Its results decide the hint of «Interrumpir al tutor hablando».
 */
@Component({
  selector: 'app-echo-bench-page',
  imports: [MatButton, MatCheckbox, MatFormField, MatIcon, MatLabel, MatOption, MatSelect],
  providers: [EchoBench],
  templateUrl: './echo-bench-page.html',
})
export class EchoBenchPage {
  protected readonly bench = inject(EchoBench);
  private readonly loader = inject(SpeechLoader);
  private readonly clipboard = inject(DOCUMENT).defaultView?.navigator.clipboard;

  private readonly speech = resource({
    loader: () => this.loader.load().catch(() => undefined),
  });
  protected readonly voices = resource({
    params: () => this.speech.value(),
    loader: ({ params }) => params.voices('es'),
    defaultValue: [],
  });
  protected readonly voiceId = linkedSignal(() => this.voices.value()[0]?.id ?? '');
  protected readonly talkOver = signal(false);

  /** The mode being tried; null while idle. */
  protected readonly running = signal<BenchMode | null>(null);
  /** The tutor speaks and the student chose to speak over it: now is the time. */
  protected readonly talkNow = signal(false);
  private readonly trials = signal<readonly Trial[]>([]);
  protected readonly copied = signal(false);

  protected readonly modeNames = MODE_NAMES;
  protected readonly tutorSentence = TUTOR_SENTENCE;
  protected readonly studentSentence = STUDENT_SENTENCE;
  protected readonly voiceName = voiceName;
  protected readonly rows = computed(() => this.trials().map(row));

  /** The results as a Markdown table, for the diary of the step. */
  protected readonly markdown = computed(() => {
    const trials = this.trials();
    const lines = [
      `- Navegador: ${this.bench.userAgent}`,
      `- Reconocimiento estándar: ${this.bench.standardRecognition ? 'sí' : 'no'} · start(audioTrack): ${this.bench.readsTracks ? 'sí' : 'no'} · la llamada lo usa: ${this.bench.callUsesTracks ? 'sí' : 'no'}`,
      `- Voz: ${[...new Set(trials.map((trial) => trial.voice))].join(', ')}`,
      '',
      '| Modo | Voz del tutor oída | Tu frase oída | Silencio | Con el tutor | Voz detectada | Apertura | Transcripción |',
      '| --- | --- | --- | --- | --- | --- | --- | --- |',
      ...this.rows().map(
        (each) =>
          `| ${each.mode} | ${each.tutor} | ${each.student} | ${each.silence} | ${each.speaking} | ${each.voice} | ${each.open} | ${each.transcript} |`,
      ),
    ];
    return lines.join('\n');
  });

  /** Each mode of this browser in turn, with the voice chosen. */
  protected async run(): Promise<void> {
    const speech = this.speech.value();
    const voice = this.voices.value().find((each) => each.id === this.voiceId());
    if (!speech || !voice || this.running()) return;
    this.copied.set(false);
    for (const mode of this.bench.modes) {
      this.running.set(mode);
      const talkedOver = this.talkOver();
      const result = await this.bench.trial(mode, async () => {
        this.talkNow.set(talkedOver);
        try {
          await speech.speak(TUTOR_SENTENCE, { voiceId: voice.id, rate: 'normal' });
        } catch {
          // A voice that fails leaves the trial in silence: the table says what it heard
        } finally {
          this.talkNow.set(false);
        }
      });
      this.trials.update((trials) => [...trials, { result, voice: voiceName(voice), talkedOver }]);
    }
    this.running.set(null);
  }

  protected clear(): void {
    this.trials.set([]);
    this.copied.set(false);
  }

  protected async copy(): Promise<void> {
    await this.clipboard?.writeText(this.markdown());
    this.copied.set(true);
  }
}
