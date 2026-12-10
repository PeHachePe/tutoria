import { computed, effect, inject, resource, Service, type Signal, signal } from '@angular/core';

import { LanguageService } from '../../core/i18n/language-service';
import { SpeechLoader } from '../../core/speech/speech-loader';
import type {
  Listening,
  ListenOptions,
  RecognitionPlace,
  SpeechService,
  SpeechVoice,
  Transcript,
} from '../../core/speech/speech-service';
import { SettingsStore } from './settings-store';
import type { UnsupportedReason } from './unsupported-reason';

/**
 * How ready the voice is for what the student asked (7.4i6): `off`, `preparing` (the code downloads
 * and the browser says where it listens), `ready`, `failed` (the code did not come, or the browser
 * cannot recognise) or `no-voice` (it can listen but has no voice of the language to speak with).
 */
export type VoiceReadiness = 'off' | 'preparing' | 'ready' | 'failed' | 'no-voice';

/** What «Probar» says with each voice. */
const SAMPLE = $localize`:@@settings.voice.sample:Hola, soy tu tutor. ¿Seguimos con el ejercicio?`;

/**
 * The student's voice settings joined with what the browser can do (2.11, D-071): it loads the
 * speech only with the voice on, gives the voices of the interface's language, the most natural
 * first, and the tutor's: the chosen one while it still exists, or else the most natural (D-078).
 * It also says where the browser would transcribe the voice and opens the microphone. Not a store:
 * it keeps no state but what is being tried or downloaded. The settings, the chat, the dictation
 * and, later, the call use it.
 */
@Service()
export class StudentVoice {
  private readonly settings = inject(SettingsStore);
  private readonly loader = inject(SpeechLoader);
  private readonly locale = inject(LanguageService).locale;

  private readonly speechResource = resource({
    params: () => (this.settings.voice() ? true : undefined),
    // Without the code (offline, a stale chunk), the voice stays silent: everything is written
    loader: () => this.loader.load().catch(() => undefined),
  });
  private readonly voicesResource = resource({
    params: () => this.speechResource.value(),
    loader: ({ params }) => params.voices(this.locale).catch(() => []),
    defaultValue: [],
  });
  private readonly recognitionResource = resource({
    params: () => this.speechResource.value(),
    loader: ({ params }) => this.askRecognition(params),
  });

  /** The speech of the browser, loaded only with the voice on; undefined until then. */
  readonly speech: Signal<SpeechService | undefined> = this.speechResource.value;
  /** The voices of the language of the interface, the most natural first; none until they load. */
  readonly voices: Signal<readonly SpeechVoice[]> = this.voicesResource.value;
  /** Looking for the voices the first time; a change of them reloads the list in the background. */
  readonly voicesLoading = computed(
    () => this.speechResource.isLoading() || this.voicesResource.status() === 'loading',
  );
  /** The voice is on and the browser has voices of the language: «Escuchar» is offered. */
  readonly canSpeak = computed(() => this.settings.voice() && this.voices().length > 0);
  /** The voice the student chose, if the browser still has it in this language. */
  private readonly chosenVoice = computed(() =>
    this.voices().find((voice) => voice.id === this.settings.tutorVoice()),
  );
  /** The student chose the voice; if not, the tutor speaks with the most natural one (D-078). */
  readonly chosen = computed(() => this.chosenVoice() !== undefined);
  /** The voice of the tutor: the chosen one, or the most natural of the language. */
  readonly tutorVoice = computed(() => this.chosenVoice() ?? this.voices()[0]);

  /** Where this browser would transcribe; undefined with the voice off or while it is asked. */
  readonly recognition: Signal<RecognitionPlace | undefined> = computed(() =>
    this.settings.voice() ? this.recognitionResource.value() : undefined,
  );
  /** The browser can recognise speech: «Dictar» and the call are offered, with voices or not. */
  readonly canDictate = computed(() => {
    const place = this.recognition();
    return place !== undefined && place !== 'none';
  });
  /**
   * «Dictar» is offered (7.4i6): the browser has speech recognition, which it says without loading
   * anything, so it is there with the voice off. With the voice on, what the browser answered wins.
   */
  readonly canOffer = computed(() => {
    const place = this.recognition();
    return place === undefined ? this.loader.recognitionSupported : place !== 'none';
  });
  /**
   * This browser cannot recognise speech at all (7.4n7a): it says so without loading anything, and
   * with the voice on what the browser answered wins. «Dictar» and the call show it, disabled.
   */
  readonly recognitionUnsupported = computed(() => {
    const place = this.recognition();
    return place === undefined ? !this.loader.recognitionSupported : place === 'none';
  });
  /** Why a call is not possible in this browser (7.4n7a); null while it may be. */
  readonly callUnsupported = computed<UnsupportedReason | null>(() => {
    if (this.recognitionUnsupported()) return 'no-recognition';
    return this.callReadiness() === 'no-voice' ? 'no-voice' : null;
  });
  /** The voice is on but the code of the speech did not download (offline, a stale chunk). */
  private readonly loadFailed = computed(
    () => this.settings.voice() && this.speechResource.status() === 'resolved' && !this.speech(),
  );
  /** How ready the voice is to dictate (7.4i6): off, still preparing, ready or not possible. */
  readonly dictationReadiness = computed<VoiceReadiness>(() => {
    if (!this.settings.voice()) return 'off';
    if (this.loadFailed() || this.recognition() === 'none') return 'failed';
    return this.recognition() === undefined ? 'preparing' : 'ready';
  });
  /** The same for a call, which also needs a voice of the language to speak with (7.4i6). */
  readonly callReadiness = computed<VoiceReadiness>(() => {
    const dictation = this.dictationReadiness();
    if (dictation !== 'ready') return dictation;
    if (this.voicesLoading()) return 'preparing';
    return this.tutorVoice() ? 'ready' : 'no-voice';
  });
  /**
   * The same to read aloud (7.4n1): it needs no recognition, only a voice of the language. «Léeme el
   * enunciado» is in sight with the voice off, as «Dictar» is.
   */
  readonly speakReadiness = computed<VoiceReadiness>(() => {
    if (!this.settings.voice()) return 'off';
    if (this.loadFailed()) return 'failed';
    if (this.speech() === undefined || this.voicesLoading()) return 'preparing';
    return this.tutorVoice() ? 'ready' : 'no-voice';
  });
  /** The audio leaves the device and the student has not been told yet (2.11). */
  readonly needsAudioNotice = computed(() => {
    const place = this.recognition();
    return (place === 'server' || place === 'downloadable') && !this.settings.audioNoticeSeen();
  });

  private readonly installingState = signal(false);
  /** Downloading the language pack, from «Reconocer la voz en este equipo». */
  readonly installing = this.installingState.asReadonly();

  private readonly samplingState = signal<string | null>(null);
  /** The voice being tried with «Probar», to offer stopping it; null in silence. */
  readonly sampling = this.samplingState.asReadonly();
  /** Grows with each «Probar», so only the latest one ends the trying. */
  private samples = 0;

  constructor() {
    // Boundary with Web Speech (4.8): the browser tells when its voices change (one downloaded with
    // the page open, as the settings suggest), and the list follows without reloading the page
    effect((onCleanup) => {
      const speech = this.speech();
      if (speech) onCleanup(speech.onVoicesChanged(() => this.voicesResource.reload()));
    });
  }

  /**
   * Says a sentence with the tutor's voice and rate, and tells when its sound starts; `cancelled`
   * without a voice. Rejects with a SpeechError.
   */
  async say(sentence: string, started?: () => void): Promise<'ended' | 'cancelled'> {
    const speech = this.speech();
    const voice = this.tutorVoice();
    if (!speech || !voice) return 'cancelled';
    return speech.speak(sentence, { voiceId: voice.id, rate: this.settings.speechRate(), started });
  }

  /** «Probar»: stops what sounds and says the sample with that voice; never rejects. */
  async sample(voiceId: string): Promise<void> {
    const speech = this.speech();
    if (!speech) return;
    speech.stopSpeaking();
    const run = ++this.samples;
    this.samplingState.set(voiceId);
    try {
      await speech.speak(SAMPLE, { voiceId, rate: this.settings.speechRate() });
    } catch {
      // A sample that fails is only silence: the list is still there to try another voice
    }
    // Another sample may have started meanwhile, even of the same voice: that one is still sounding
    if (run === this.samples) this.samplingState.set(null);
  }

  stop(): void {
    this.samplingState.set(null);
    this.speech()?.stopSpeaking();
  }

  /**
   * «Reconocer la voz en este equipo»: downloads the pack of the interface's language and asks
   * again where it transcribes, so the dictation uses the device from then on. Says whether it
   * recognises on the device now.
   */
  async installRecognition(): Promise<boolean> {
    const speech = this.speech();
    if (!speech) return false;
    this.installingState.set(true);
    try {
      await speech.installRecognition(this.locale);
      this.recognitionResource.set(await this.askRecognition(speech));
    } finally {
      this.installingState.set(false);
    }
    return this.recognition() === 'device';
  }

  /**
   * How the notice of the audio offers to recognise on this device (7.4m, D-155): only where the
   * browser can download the pack of the language; undefined elsewhere.
   */
  readonly deviceInstall = computed(() =>
    this.recognition() === 'downloadable' ? () => this.installRecognition() : undefined,
  );

  /** Where it transcribes; a browser that cannot answer is one that cannot recognise. */
  private askRecognition(speech: SpeechService): Promise<RecognitionPlace> {
    return speech.recognition(this.locale).catch(() => 'none' as const);
  }

  /**
   * The call tells the student's voice over the tutor by its level, not by the recognition, which
   * gives nothing meanwhile and then the tutor's own words (Edge, 7.4n7b).
   */
  readonly voiceByLevel = computed(() => this.speech()?.voiceByLevel ?? false);

  /**
   * Watches the student's voice by its level while the tutor speaks, where the recognition cannot
   * (Edge, 7.4n7b); what stops it, or null where it is not needed or the voice is off.
   */
  watchVoice(voice: () => void): (() => void) | null {
    const speech = this.speech();
    return speech && this.settings.voice() ? speech.watchVoice(voice) : null;
  }

  /** Opens the microphone in the language of the interface; null with the voice off. */
  listen(heard: (transcript: Transcript) => void, options?: ListenOptions): Listening | null {
    const speech = this.speech();
    return speech && this.settings.voice() ? speech.listen(this.locale, heard, options) : null;
  }
}
