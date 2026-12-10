import {
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  inject,
  Service,
  signal,
  untracked,
} from '@angular/core';

import { LanguageService } from '../../core/i18n/language-service';
import { CallSounds } from '../../core/speech/call-sounds';
import {
  type Listening,
  type ListeningEnd,
  type ListenError,
  SPEECH_RATES,
  type Transcript,
} from '../../core/speech/speech-service';
import { createDebouncer, type Debouncer } from '../../shared/create-debouncer';
import { SettingsStore } from '../settings/settings-store';
import { StudentVoice } from '../settings/student-voice';
import { type CallCommand, callCommand } from './call-command';
import { isEcho, isFragment } from './is-echo';
import { appendDictation } from './tutor/append-dictation';
import { callFailurePhrase } from './tutor/call-failure-phrase';
import { MAX_QUESTION_LENGTH } from './tutor/question-limit';
import { type AnswerEnd, type AnswerFollower, TutorSpeaker } from './tutor-speaker';
import { type TutorTurn, TutorStore } from './tutor-store';

/** Where a call is (2.11): listening, hearing the student, the tutor thinking or speaking, on hold. */
export type CallState = 'listening' | 'hearing' | 'thinking' | 'speaking' | 'standby';

/** Why a call ended by itself: the microphone failed, or it kept closing by itself. */
export type CallNotice = ListenError | 'unstable';

/** The times of a call (2.11), to adjust once tried. */
export const CALL_TIMES = {
  /** Silence that ends the turn of the student and sends it. */
  turnSilenceMs: 1_500,
  /** Without a voice, the call goes on hold: in a classroom, an open microphone hears the others. */
  standbyMs: 90_000,
  /** To answer the tutor when its answer came with the call on hold. */
  replyWindowMs: 10_000,
  /** A microphone that closes by itself this soon after opening is not listening. */
  quickCloseMs: 1_000,
} as const;

/** Quick closes in a row that end the call: the microphone does not stay open. */
export const MAX_QUICK_CLOSES = 3;

/**
 * The marks of a turn (`performance.mark`), to measure the pause before the tutor is heard (2.11):
 * the last word of the student, the sending, the first text and the first sound of the answer.
 */
export const CALL_MARKS = {
  lastWord: 'tutoria-call-last-word',
  sent: 'tutoria-call-sent',
  firstText: 'tutoria-call-first-text',
  firstSound: 'tutoria-call-first-sound',
} as const;

/** What the call says first: a fixed sentence, not a turn. */
const GREETING = $localize`:@@call.greeting:Te escucho.`;

/** What the tutor answers to an order of the call said alone (7.4n7a). */
const ORDER_REPLIES = {
  slower: $localize`:@@call.order.slower:Vale, más despacio.`,
  faster: $localize`:@@call.order.faster:Vale, más deprisa.`,
  slowest: $localize`:@@call.order.slowest:Ya hablo lo más despacio que puedo.`,
  fastest: $localize`:@@call.order.fastest:Ya hablo lo más deprisa que puedo.`,
  nothingToRepeat: $localize`:@@call.order.nothingToRepeat:Aún no te he respondido nada que repetir.`,
} as const;

/**
 * Where the call is inside: the tutor's answer is thinking until it sounds, and a fixed sentence
 * (the failure of an answer) is the tutor speaking.
 */
type Phase = 'listening' | 'hearing' | 'answer' | 'phrase' | 'standby';

/**
 * The call with the tutor (2.11, 6.1c): a conversation by turns and hands-free, over the same
 * TutorStore, which does not change. The student speaks, and 1.5 s of silence sends what the browser
 * understood; the tutor's answer is said, with the microphone closed, and then it listens again.
 * The keyboard is still a whole channel: a written question or a hint is said too. It needs no
 * watcher of its own: TutorSpeaker, which already follows the conversation, tells it how each answer
 * goes; the rest are its methods and its times. Screen scoped (the workspace route); not in the
 * teacher's preview, who has no voice (D-061).
 */
@Service({ autoProvided: false })
export class VoiceCall {
  private readonly tutor = inject(TutorStore);
  private readonly speaker = inject(TutorSpeaker);
  private readonly voice = inject(StudentVoice);
  private readonly settings = inject(SettingsStore);
  private readonly document = inject(DOCUMENT);
  private readonly locale = inject(LanguageService).locale;
  private readonly sounds = inject(CallSounds);

  private readonly phase = signal<Phase | null>(null);
  /** The answer the call follows, once it has arrived. */
  private readonly answerId = signal<string | null>(null);
  private readonly heardState = signal('');
  private readonly microphoneState = signal(false);
  private readonly noticeState = signal<CallNotice | null>(null);

  /** Where the call is; null without one. Thinking until the first sentence of the answer sounds. */
  readonly state = computed<CallState | null>(() => {
    const phase = this.phase();
    if (phase === 'answer') {
      const id = this.answerId();
      return id !== null && this.speaker.speakingTurnId() === id ? 'speaking' : 'thinking';
    }
    return phase === 'phrase' ? 'speaking' : phase;
  });
  readonly active = computed(() => this.phase() !== null);
  /** What the browser has understood of the turn of the student. */
  readonly heard = this.heardState.asReadonly();
  /** Always in sight while it is open (2.11). */
  readonly microphoneOpen = this.microphoneState.asReadonly();
  /** Why the last call ended by itself; null once another starts. */
  readonly notice = this.noticeState.asReadonly();
  /** A voice to speak with, the recognition of the browser and a conversation that takes questions. */
  readonly canCall = computed(
    () => this.voice.tutorVoice() !== undefined && this.voice.canDictate() && this.takesQuestions(),
  );
  /**
   * «Llamar al tutor» is in sight (7.4i6): with the voice off wherever the browser recognises speech,
   * and with it on while it is still preparing or when a call is possible. Pressing it with the voice
   * off turns it on.
   */
  readonly canOffer = computed(
    () =>
      this.takesQuestions() &&
      this.voice.canOffer() &&
      !['failed', 'no-voice'].includes(this.voice.callReadiness()),
  );
  /**
   * Why this browser cannot call (7.4n7a), where the conversation takes questions: «Llamar al tutor»
   * is then in sight, disabled and struck through, with the reason. Null while a call may be.
   */
  readonly unsupported = computed(() =>
    this.takesQuestions() ? this.voice.callUnsupported() : null,
  );
  /** The conversation takes questions. */
  private readonly takesQuestions = computed(
    () =>
      !this.tutor.readonly() &&
      !this.tutor.off() &&
      !this.tutor.loading() &&
      !this.tutor.loadError(),
  );

  private listening: Listening | null = null;
  /** The microphone that tells the student's voice by its level, in Edge (7.4n7b); null without. */
  private stopWatching: (() => void) | null = null;
  private openedAt = 0;
  private quickCloses = 0;
  /** What the browser fixed of the turn; what it is still understanding goes after it. */
  private fixed = '';
  private lastWordAt = 0;
  /** A question said while the tutor still writes an answer: it goes once it is whole. */
  private waiting: string | null = null;
  /** The answer came with the call on hold: after it, only a moment to reply. */
  private fromStandby = false;
  /** The call asked, and the next answer is its own: only that one is measured. */
  private asked = false;
  private measuring = false;

  private readonly turnSilence = createDebouncer(CALL_TIMES.turnSilenceMs);
  private readonly standbyTimer = createDebouncer(CALL_TIMES.standbyMs);
  private readonly replyTimer = createDebouncer(CALL_TIMES.replyWindowMs);

  private readonly follower: AnswerFollower = {
    following: (turn) => this.answering(turn),
    wrote: () => this.mark(CALL_MARKS.firstText),
    sounded: () => {
      this.mark(CALL_MARKS.firstSound);
      this.measuring = false;
      this.watchVoice();
    },
    ended: (how, turn) => this.answerEnded(how, turn),
    closed: () => this.hangUp(),
    free: () => this.sendWaiting(),
  };

  /**
   * The teacher switches the tutor off for an exam while the student talks to it (D-150): the call
   * ends at once, with the microphone. The change comes from Realtime, the server or a reload, none
   * of them here, and what it stops is the Web Speech of the browser.
   */
  protected readonly hangUpWhenOff = effect(() => {
    if (this.tutor.off()) untracked(() => this.hangUp());
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.hangUp());
  }

  /**
   * «Llamar al tutor» was pressed (7.4n7a): it rings while the voice and the microphone get ready,
   * until the call starts or cannot.
   */
  ring(): void {
    this.sounds.ring(this.settings.ringStyle());
  }

  /** The call will not start now (the notice of the audio, or the voice failed): the ring stops. */
  stopRinging(): void {
    this.sounds.stop();
  }

  /** «Llamar al tutor»: a click, «Te escucho» and, once said, it listens. */
  start(): void {
    if (!this.canCall() || this.phase()) {
      this.sounds.stop();
      return;
    }
    this.noticeState.set(null);
    this.quickCloses = 0;
    this.speaker.follow(this.follower);
    this.phase.set('listening');
    void this.sounds.connect().then(() => {
      // Hung up during the click
      if (this.phase() !== 'listening' || this.listening) return;
      // Said with the microphone closed: it would hear the tutor
      void this.speaker.say(GREETING).then(() => {
        if (this.phase() === 'listening' && !this.listening) this.openMicrophone(this.standbyTimer);
      });
    });
  }

  /** «Colgar», and another exercise, a submitted attempt or leaving the screen: with the beeps. */
  hangUp(): void {
    if (!this.phase()) return;
    this.speaker.follow(null);
    this.quiet();
    this.phase.set(null);
    this.speaker.stop();
    this.sounds.hangUp();
  }

  /** «Interrumpir», and Control alone: silences the tutor at once, and listens. */
  interrupt(): void {
    if (this.state() === 'speaking') this.speaker.stop();
  }

  /** Esc: drops what was being said, and listens again from nothing. */
  discard(): void {
    if (this.phase() !== 'hearing') return;
    this.quiet();
    this.phase.set('listening');
    this.openMicrophone(this.standbyTimer);
  }

  /** «Corregir»: the call waits on hold and gives what was said, for the field. */
  correct(): string {
    if (this.phase() !== 'hearing') return '';
    const heard = this.heardState();
    this.toStandby();
    return heard;
  }

  /** «Seguir hablando». */
  resume(): void {
    if (this.phase() !== 'standby') return;
    this.quickCloses = 0;
    this.phase.set('listening');
    this.openMicrophone(this.standbyTimer);
  }

  /** «Pausar», and the tab hidden: on hold, with the microphone closed and the tutor silent. */
  hold(): void {
    const phase = this.phase();
    if (phase && phase !== 'standby') this.toStandby();
  }

  /**
   * Ctrl + .: pauses the call, whatever it is doing, or resumes it on hold. Only on purpose, with a
   * combination, does the microphone open.
   */
  toggleHold(): void {
    if (this.phase() === 'standby') this.resume();
    else this.hold();
  }

  /**
   * «Interrumpir al tutor hablando» from the menu of the call (7.4n7b): kept as in Ajustes, and at
   * once over the answer being said, so the student need not wait for the next one to try it.
   */
  setInterruptBySpeaking(on: boolean): void {
    this.settings.setInterruptBySpeaking(on);
    if (this.phase() !== 'answer') return;
    if (on) {
      if (!this.voice.voiceByLevel()) this.openMicrophone();
      else if (this.state() === 'speaking') this.watchVoice();
    } else {
      this.closeMicrophone();
      this.unwatchVoice();
    }
  }

  /** Opens a new microphone; with a timer, hearing nothing in that time puts the call on hold. */
  private openMicrophone(onHoldAfter?: Debouncer): void {
    this.closeMicrophone();
    onHoldAfter?.schedule(() => this.toStandby());
    this.listen();
  }

  /** Listens, without touching the state, what was heard or the times. */
  private listen(): void {
    // A closed microphone gives nothing more (SpeechService), so what it hears is always this one's.
    // With echo cancellation where the browser allows it (7.4n7b): the tutor sounds in the call.
    // That of the page for a voice of the network, which cuts the tutor sooner; that of all the
    // system for one of the system, which the page alone does not remove (D-164). `isEcho()` still
    // filters what gets through
    const echoCancellation = this.voice.tutorVoice()?.local === false ? 'page' : 'system';
    const listening = this.voice.listen((transcript) => this.hear(transcript), {
      echoCancellation,
    });
    if (!listening) {
      this.hangUp();
      return;
    }
    this.listening = listening;
    this.openedAt = Date.now();
    this.microphoneState.set(true);
    void listening.ended.then((end) => this.microphoneEnded(listening, end));
  }

  private closeMicrophone(): void {
    const listening = this.listening;
    this.listening = null;
    this.microphoneState.set(false);
    listening?.stop();
  }

  private hear({ text, final }: Transcript): void {
    const phase = this.phase();
    if (phase === 'answer') {
      // Only with «Interrumpir al tutor hablando»: the tutor heard through the speakers is not the
      // student. The recognition comes late, so the sentence before counts too
      const spoken = this.speaker.said().slice(-2).join(' ');
      // An order said alone does not interrupt (7.4n7a): it is done once the browser fixes it. One
      // the tutor says itself is its echo
      const command = callCommand(text, this.locale);
      if (command && !isFragment(text, spoken)) {
        if (final) this.obeyWhileSpeaking(command);
        return;
      }
      if (isEcho(text, spoken)) return;
      this.phase.set('hearing');
      this.answerId.set(null);
      this.speaker.stop();
    } else if (phase === 'listening') {
      if (!text.trim()) return;
      this.phase.set('hearing');
      this.standbyTimer.cancel();
      this.replyTimer.cancel();
    }
    const heard = appendDictation(this.fixed, text, MAX_QUESTION_LENGTH);
    if (final) this.fixed = heard;
    this.heardState.set(heard);
    this.lastWordAt = performance.now();
    this.turnSilence.schedule(() => this.endTurn());
  }

  /**
   * Where the recognition gives nothing while the tutor speaks (Edge, 7.4n7b): a microphone with
   * echo cancellation watches the level, and a voice over the tutor's silences it. Only with
   * «Interrumpir al tutor hablando», from the first sound of the answer: before it, the echo
   * cancellation has nothing to adapt to.
   */
  private watchVoice(): void {
    if (this.stopWatching || !this.settings.interruptBySpeaking()) return;
    this.stopWatching = this.voice.watchVoice(() => this.interrupt());
    // A microphone open, even if only for its level, is always in sight (2.11)
    if (this.stopWatching) this.microphoneState.set(true);
  }

  private unwatchVoice(): void {
    if (!this.stopWatching) return;
    this.stopWatching();
    this.stopWatching = null;
    this.microphoneState.set(this.listening !== null);
  }

  /** The student was silent: the question goes, and the tutor thinks it with the microphone closed. */
  private endTurn(): void {
    const question = this.heardState();
    const command = callCommand(question, this.locale);
    this.quiet();
    if (command) {
      this.obey(command);
      return;
    }
    this.phase.set('answer');
    performance.mark(CALL_MARKS.lastWord, { startTime: this.lastWordAt });
    this.waiting = question;
    this.sendWaiting();
  }

  /** An order said alone as the turn of the student (7.4n7a): done, and not sent to the tutor. */
  private obey(command: CallCommand): void {
    if (command === 'hang-up') {
      this.hangUp();
      return;
    }
    if (command === 'repeat') {
      const last = this.tutor
        .turns()
        .filter((turn) => turn.status === 'done' && turn.answer)
        .at(-1);
      // Said again as a new answer: the call follows it, as with «Escuchar»
      if (last && this.speaker.ready()) this.speaker.listen(last.id);
      else this.sayThenListen(ORDER_REPLIES.nothingToRepeat);
      return;
    }
    const changed = this.changeRate(command);
    const slower = command === 'slower';
    // Said at the new speed, which is how the student hears that it changed
    this.sayThenListen(
      changed
        ? ORDER_REPLIES[slower ? 'slower' : 'faster']
        : ORDER_REPLIES[slower ? 'slowest' : 'fastest'],
    );
  }

  /** An order said over the tutor: it keeps speaking, unless the order is to stop or repeat. */
  private obeyWhileSpeaking(command: CallCommand): void {
    if (command === 'hang-up') this.hangUp();
    else if (command === 'repeat') this.speaker.repeat();
    // From its next sentence: each one takes the speed when it starts
    else this.changeRate(command);
  }

  /** One step slower or faster, kept in the settings; whether there was a step to take. */
  private changeRate(command: 'slower' | 'faster'): boolean {
    const index =
      SPEECH_RATES.indexOf(this.settings.speechRate()) + (command === 'slower' ? -1 : 1);
    const rate = SPEECH_RATES[index];
    if (!rate) return false;
    this.settings.setSpeechRate(rate);
    return true;
  }

  /** The tutor says a fixed sentence, and then it is the turn of the student. */
  private sayThenListen(sentence: string): void {
    this.phase.set('phrase');
    void this.speaker.say(sentence).then(() => {
      if (this.phase() === 'phrase') this.afterTutor();
    });
  }

  /** Sends the question said, unless the tutor still writes an answer: then, once it is whole. */
  private sendWaiting(): void {
    const question = this.waiting;
    if (question === null || !this.tutor.canAsk()) return;
    this.waiting = null;
    this.asked = true;
    performance.mark(CALL_MARKS.sent);
    void this.tutor.ask(question, 'call');
  }

  /** A new answer is said: the one the call asked, or a written question, a hint, «Escuchar». */
  private answering(turn: TutorTurn): void {
    const phase = this.phase();
    const fromStandby = phase === 'standby' || (phase === 'answer' && this.fromStandby);
    this.measuring = this.asked;
    this.asked = false;
    this.quiet();
    this.fromStandby = fromStandby;
    this.phase.set('answer');
    this.answerId.set(turn.id);
    // Only with «Interrumpir al tutor hablando» does the microphone stay open while it speaks. In
    // Edge, not the recognition's: it would give the tutor's words once silenced (D-164). There the
    // level tells the voice, and «Interrumpir» opens a microphone that never heard the tutor
    if (this.settings.interruptBySpeaking() && !this.voice.voiceByLevel()) this.openMicrophone();
  }

  private answerEnded(how: AnswerEnd, turn?: TutorTurn): void {
    if (this.phase() !== 'answer') return;
    this.measuring = false;
    if (how === 'failed') this.sayFailure(turn?.error);
    else this.afterTutor();
  }

  /** The tutor says the answer failed; with too many questions, the call waits on hold. */
  private sayFailure(error: unknown): void {
    const { text, hold } = callFailurePhrase(error, Date.now());
    this.quiet();
    this.phase.set('phrase');
    void this.speaker.say(text).then(() => {
      if (this.phase() !== 'phrase') return;
      if (hold) this.toStandby();
      else this.afterTutor();
    });
  }

  /** The tutor is done: the turn of the student, or on hold with the tab hidden. */
  private afterTutor(): void {
    if (this.document.visibilityState === 'hidden') {
      this.toStandby();
      return;
    }
    const onHoldAfter = this.fromStandby ? this.replyTimer : this.standbyTimer;
    this.quiet();
    this.phase.set('listening');
    // A microphone of its own: one left open would still give what it heard of the tutor
    this.openMicrophone(onHoldAfter);
  }

  private toStandby(): void {
    this.quiet();
    this.phase.set('standby');
    this.speaker.stop();
  }

  /** Closes the microphone, stops the times and forgets the turn. */
  private quiet(): void {
    this.closeMicrophone();
    this.unwatchVoice();
    this.turnSilence.cancel();
    this.standbyTimer.cancel();
    this.replyTimer.cancel();
    this.fixed = '';
    this.heardState.set('');
    this.waiting = null;
    this.fromStandby = false;
    this.answerId.set(null);
  }

  /** The microphone ended by itself: an error ends the call; silence opens it again, as it was. */
  private microphoneEnded(listening: Listening, end: ListeningEnd): void {
    if (listening !== this.listening) return;
    this.listening = null;
    this.microphoneState.set(false);
    if (end !== 'silence' && end !== 'stopped') {
      this.hangUp();
      this.noticeState.set(end);
      return;
    }
    const quick = Date.now() - this.openedAt < CALL_TIMES.quickCloseMs;
    this.quickCloses = quick ? this.quickCloses + 1 : 0;
    if (this.quickCloses >= MAX_QUICK_CLOSES) {
      this.hangUp();
      this.noticeState.set('unstable');
      return;
    }
    // The browser stops listening when it hears nothing for a while: what it gave stays
    this.fixed = this.heardState();
    this.listen();
  }

  private mark(name: string): void {
    if (this.measuring) performance.mark(name);
  }
}
