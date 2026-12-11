import { Clipboard } from '@angular/cdk/clipboard';
import { DatePipe, formatDate, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DOCUMENT,
  ElementRef,
  inject,
  Injector,
  input,
  LOCALE_ID,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltip } from '@angular/material/tooltip';

import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AuthStore } from '../../../auth/auth-store';
import { APP_PATHS } from '../../../core/app-paths';
import { APP_VERSION } from '../../../core/app-version';
import { LanguageService } from '../../../core/i18n/language-service';
import type { Exercise } from '../../../data/exercise';
import { exerciseText } from '../../../data/localized-text';
import { MAX_HINT_LEVEL, raisesHintLevel, type ToolRequest } from '../../../data/tutor';
import { COPIED_FEEDBACK_MS } from '../../../shared/code-block/code-block';
import { createClock } from '../../../shared/create-clock';
import { downloadText } from '../../../shared/download-text';
import { Mascot, type MascotMood } from '../../../shared/mascot/mascot';
import { LoadingSkeleton } from '../../../shared/skeleton/loading-skeleton';
import { Skeleton } from '../../../shared/skeleton/skeleton';
import { SettingsStore } from '../../settings/settings-store';
import { StudentVoice } from '../../settings/student-voice';
import { UNSUPPORTED_REASONS } from '../../settings/unsupported-reason';
import { quickVoices, voiceRegion } from '../../settings/voice-options';
import { voiceStart, type VoiceStartFailure } from '../../settings/voice-start';
import { AttemptStore } from '../attempt-store';
import { TutorSpeaker } from '../tutor-speaker';
import { TutorStore, type TutorTurn } from '../tutor-store';
import { type CallNotice, VoiceCall } from '../voice-call';
import { AudioNotice } from './audio-notice';
import { VoiceTurnedOnNote } from './voice-turned-on-note';
import { CallBar } from './call-bar';
import { CallSettingsMenu } from './call-settings-menu';
import { HINT_LEVELS, HintLevelMeter } from './hint-level-meter';
import { hintSecondsLeft } from './hint-wait';
import { TutorComposer } from './tutor-composer';
import { TutorActions } from './tutor-actions';
import { ShownData } from '../../../shared/shown-data/shown-data';
import { SuggestedReplies } from './suggested-replies';
import { AnswerRating } from '../../../shared/answer-rating/answer-rating';
import { TUTOR_TOOL } from '../../../data/tutor/tutor-tools';
import { TutorMessage } from '../../../shared/tutor-message/tutor-message';
import { isRetryable } from '../../../shared/load-error/load-error-message';
import { RetryButton } from '../../../shared/retry-button/retry-button';
import { isSessionExpired, SignInAgain } from '../../../shared/sign-in-again/sign-in-again';
import { listenErrorMessage } from './listen-error-message';
import { tutorErrorMessage } from './tutor-error-message';
import { conversationCopyText, conversationFileName, conversationText } from './conversation-text';
import { hasReportableTurns, reportDraft, reportedTurns, browserOf } from './report-draft';
import { ReportDialog, type ReportDialogData } from './report-dialog';
import { studentPageAt } from '../../tools/student-tools';
import { GUIDE_ANCHORS, GuideAnchor } from '../../../core/guide/guide-anchor';
import { ESCAPE } from '../../../shared/keyboard-shortcuts';
import { MASCOT_AREA, type MascotArea } from '../../../mascot/mascot-area';

/** What the chat offers after a thumb down, so the student gets something out of saying it (7.4i4). */
const ANOTHER_WAY = $localize`:@@tutor.rating.anotherWay:Explícamelo de otra forma`;

/** Questions the empty chat suggests, so nobody has to think how to start. */
const SUGGESTIONS = {
  start: $localize`:@@tutor.suggestion.start:¿Por dónde empiezo?`,
  failing: $localize`:@@tutor.suggestion.failing:¿Por qué falla una de las pruebas?`,
  improve: $localize`:@@tutor.suggestion.improve:¿Se puede mejorar mi código?`,
  statement: $localize`:@@tutor.suggestion.statement:No entiendo el enunciado`,
};

/** Bubbles drawn while the conversation loads. */
const SKELETON_BUBBLES = ['w-3/4 self-start', 'w-1/2 self-end', 'w-2/3 self-start'];

/**
 * How far down the conversation an element starts, scrolled or not: `offsetTop` leaves out the
 * slide of each turn as it comes in, which would put it 0.5rem lower until it ends.
 */
function offsetIn(conversation: HTMLElement, element: HTMLElement): number {
  let offset = 0;
  for (let node: HTMLElement | null = element; node && node !== conversation;) {
    offset += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return offset;
}

/** No sentence said: the same one each time, so the messages do not change for nothing. */
const NOTHING_SAID: readonly string[] = [];

/**
 * The tutor zone of the workspace (ficha 04): the chat with the tutor (RF-05, CU-02). The student asks
 * in writing or asks for a hint, which gets more concrete with each level (2.6); the answers appear
 * as they arrive and are read aloud once complete. The mascot listens while the student writes and
 * tilts its head while the tutor thinks. A submitted attempt keeps its conversation to read.
 * Outside an exercise, the same panel holds the general conversation (7.4k, D-139), without hints.
 */
@Component({
  selector: 'app-tutor-panel',
  imports: [
    GuideAnchor,
    VoiceTurnedOnNote,
    DatePipe,
    NgTemplateOutlet,
    MatButton,
    RetryButton,
    MatIconButton,
    MatIcon,
    MatTooltip,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    RouterLink,
    Mascot,
    LoadingSkeleton,
    Skeleton,
    HintLevelMeter,
    TutorComposer,
    TutorMessage,
    TutorActions,
    ShownData,
    SuggestedReplies,
    AnswerRating,
    SignInAgain,
    AudioNotice,
    CallBar,
    CallSettingsMenu,
  ],
  templateUrl: './tutor-panel.html',
  host: {
    role: 'region',
    'aria-labelledby': 'tutor-heading',
    'aria-describedby': 'tutor-context',
    class: 'flex min-h-0 flex-col gap-3 rounded-xl bg-panel p-4',
    '[class.h-full]': 'compact()',
  },
})
export class TutorPanel {
  protected readonly anchors = GUIDE_ANCHORS;
  protected readonly escapeKey = ESCAPE;
  /** Phones: a tab of its own, which names it. */
  readonly compact = input(false);
  /**
   * What the dock button offers: to float the tutor over the code, to fix it in its column again,
   * or nothing (phones, and tablets, where the column does not fit).
   */
  readonly dock = input<'none' | 'float' | 'fix'>('none');
  readonly dockChange = output<void>();
  /** Floating, it offers to fold back into the mascot. */
  readonly minimizable = input(false);
  readonly minimize = output<void>();
  /** The exercise, whose title heads the conversation downloaded. */
  readonly exercise = input<Exercise>();
  /** A teacher trying the exercise (4.3e): nothing is kept, so there is nothing to rate (7.4i4). */
  readonly preview = input(false);
  /**
   * Drawn because the student opened it: the focus goes to the question, ready to write. Opened by
   * the page (coming into an exercise with the mascot open, 7.4k3), it takes no focus.
   */
  readonly autofocus = input(false);
  // A field, not a constructor: with one, the coverage stops counting the function Angular makes
  // for the queries of the class as run
  private readonly focusOnStart = afterNextRender(() => {
    if (this.autofocus()) this.focusQuestion();
  });

  protected readonly store = inject(TutorStore);
  /** The area of the general conversation (7.4o): what it is for and what it suggests. */
  protected readonly area = this.store.general ? inject(MASCOT_AREA) : null;
  /**
   * «¿Te ha ayudado?» (7.4i4, D-152) goes under the answers of an exercise: the general conversation
   * nobody but the student reads (D-138), and a try of a teacher keeps nothing.
   */
  protected readonly rating = computed(() => !this.store.general && !this.preview());
  /** Which conversation the panel holds (7.4k3): the general one, or that of this exercise. */
  protected readonly context = this.store.general
    ? $localize`:@@tutor.context.general:Conversación general`
    : $localize`:@@tutor.context.exercise:Sobre este ejercicio`;
  /** The tutor's voice; none in the teacher's preview (D-061). */
  protected readonly speaker = inject(TutorSpeaker, { optional: true });
  /** The call with the tutor (6.1c); none in the teacher's preview either. */
  protected readonly call = inject(VoiceCall, { optional: true });
  /** The answer the voice says, and its sentences said so far, to highlight the last (7.4n7a). */
  protected readonly spoken = computed(() => ({
    turnId: this.speaker?.speakingTurnId() ?? null,
    said: this.speaker?.said() ?? NOTHING_SAID,
  }));
  protected readonly nothingSaid = NOTHING_SAID;
  protected readonly voice = inject(StudentVoice);
  protected readonly settings = inject(SettingsStore);
  private readonly language = inject(LanguageService).locale;
  private readonly injector = inject(Injector);
  protected readonly isSessionExpired = isSessionExpired;
  /** «Reintentar» cannot help once the exercise is no longer open to the student (403). */
  protected readonly isRetryable = isRetryable;
  /** The attempt of the exercise; none in the general conversation. */
  private readonly attempt = inject(AttemptStore, { optional: true });
  private readonly user = inject(AuthStore).user;
  private readonly locale = inject(LOCALE_ID);
  /** The code as it is now: a fix of the tutor is shown against it (2.5f). */
  protected readonly code = computed(() => this.attempt?.attempt()?.currentCode);

  protected readonly skeletonBubbles = SKELETON_BUBBLES;
  /** Offered too under a refusal to give the solution (D-044). */
  protected readonly statementSuggestion = SUGGESTIONS.statement;
  protected readonly maxHintLevel = MAX_HINT_LEVEL;
  private readonly document = inject(DOCUMENT);
  private readonly clipboard = inject(Clipboard);
  /** The answer just copied: its button says «Copiada» for a moment, as a block of code does. */
  protected readonly copiedTurnId = signal<string | null>(null);
  /** Told apart from «Copiar» of a block of code in the answer, with the word seen first. */
  protected readonly copyLabel = $localize`:@@tutor.copyLabel:Copiar la respuesta`;
  /**
   * The wait for «Copiar» again. Leaving the panel before it ends only sets a signal nobody shows,
   * so it needs no cleanup.
   */
  private copiedFeedback: ReturnType<typeof setTimeout> | undefined;

  /**
   * «Descargar la conversación» (6.1c), once there is an answer to keep: the title of the exercise
   * as the screen shows it, which heads the file.
   */
  protected readonly downloadTitle = computed(() => {
    const exercise = this.exercise();
    const answered = this.store.turns().some((turn) => turn.status === 'done' && turn.answer);
    return exercise && answered ? exerciseText(exercise, this.language).title : undefined;
  });

  protected download(title: string): void {
    const at = new Date();
    downloadText(
      this.document,
      conversationFileName(title, at, this.locale),
      conversationText({ title, at, locale: this.locale, turns: this.store.turns() }),
    );
  }

  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);

  /** «Más opciones» once there is a turn whole or failed (7.4k5): there is something to copy. */
  protected readonly hasTurns = computed(() => hasReportableTurns(this.store.turns()));

  /** Only a student reports a problem: not a teacher trying the exercise (D-145). */
  protected readonly canReport = computed(() => this.user()?.role === 'student');

  /** The tutor's voice now: the chosen one, or the most natural (D-078). */
  protected readonly tutorVoiceId = computed(() => this.voice.tutorVoice()?.id);
  /**
   * The quick choice of the voice (7.4m, D-155): with the voice on, where the tutor can speak, and
   * not in a teacher's try, which has no voice. One voice is nothing to choose from: no menu then.
   */
  protected readonly voiceChoices = computed(() =>
    this.speaker && !this.preview() && this.voice.canSpeak()
      ? quickVoices(this.voice.voices(), this.tutorVoiceId()).map((voice) => {
          const region = voiceRegion(voice, this.language);
          return { id: voice.id, label: region ? `${voice.name} · ${region}` : voice.name };
        })
      : [],
  );
  protected readonly settingsPath = APP_PATHS.student.settings;

  /**
   * A voice of the quick choice: the tutor speaks with it from now on, and says the sample with it
   * so it is heard, unless something already sounds, which it would cut (an answer or a call).
   */
  protected chooseVoice(id: string): void {
    this.settings.setTutorVoice(id);
    if (!this.call?.active() && !this.speaker?.speakingTurnId()) void this.voice.sample(id);
  }

  /** The title of the exercise as the screen shows it; none in the general conversation. */
  private readonly exerciseTitle = computed(() => {
    const exercise = this.exercise();
    return exercise ? exerciseText(exercise, this.language).title : undefined;
  });

  /**
   * «Copiar la conversación» (7.4k5): as it is seen, with what the tutor looked up and its buttons,
   * to paste it anywhere without sending anything.
   */
  protected copyConversation(): void {
    const title = this.exerciseTitle();
    const text = conversationCopyText({
      ...(title === undefined ? {} : { title }),
      at: new Date(),
      locale: this.locale,
      turns: this.store.turns(),
      code: this.code() ?? '',
      ...(this.area?.labels ? { labels: this.area.labels } : {}),
    });
    this.snackBar.open(
      this.clipboard.copy(text)
        ? $localize`:@@tutor.copyConversation.done:Conversación copiada.`
        : $localize`:@@tutor.copyConversation.failed:No se ha podido copiar la conversación.`,
    );
  }

  /** «Informar de un problema» (7.4k5, D-145): the dialog says what goes before sending it. */
  protected async openReport(): Promise<void> {
    const turns = this.store.turns();
    const attemptId = this.attempt?.attempt()?.id;
    // Where the student is when they open it, as the general conversation asks (D-143)
    const page = attemptId ? undefined : studentPageAt(this.router.url);
    const title = this.exerciseTitle();
    const data: ReportDialogData = {
      general: this.store.general,
      ...(title === undefined ? {} : { exerciseTitle: title }),
      turnCount: reportedTurns(turns).length,
      draft: (comment) =>
        reportDraft(turns, {
          ...(attemptId ? { attemptId } : {}),
          ...(page ? { page } : {}),
          comment,
          language: this.language,
          appVersion: APP_VERSION,
          browser: browserOf(this.document.defaultView),
        }),
    };
    const ref = this.dialog.open<ReportDialog, ReportDialogData, boolean>(ReportDialog, { data });
    if (await firstValueFrom(ref.afterClosed())) {
      this.snackBar.open($localize`:@@tutorReport.done:Informe enviado. ¡Gracias!`);
    }
  }

  /** Copies an answer of the tutor, to keep it in the student's notes (1.7). */
  protected copy(turn: TutorTurn): void {
    if (!this.clipboard.copy(turn.answer)) return;
    this.copiedTurnId.set(turn.id);
    clearTimeout(this.copiedFeedback);
    this.copiedFeedback = setTimeout(() => this.copiedTurnId.set(null), COPIED_FEEDBACK_MS);
  }

  protected readonly dockLabel = computed(() =>
    this.dock() === 'float'
      ? $localize`:@@tutor.float:Hacer flotante el tutor`
      : $localize`:@@tutor.fix:Fijar el tutor a la derecha`,
  );

  /** The student is writing to the tutor: the mascot listens, with its tongue out. */
  protected readonly composing = signal(false);

  private readonly reactionMode = this.settings.reactions;
  /** The mascot moves with the emotion of each new answer (1.8), unless the reactions are off. */
  protected readonly mascotReaction = computed(() =>
    this.reactionMode() === 'off' ? null : this.store.reaction(),
  );

  protected readonly mascotMood = computed<MascotMood>(() => {
    // Speaking wins: an answer read aloud while it still arrives is already being said
    if (this.speaker?.speakingTurnId()) return 'speaking';
    if (this.store.answering()) return 'thinking';
    return this.composing() ? 'chat' : 'idle';
  });

  protected readonly greeting = computed(() => {
    const firstName = this.user()?.name.split(' ')[0];
    return firstName
      ? $localize`:@@tutor.greeting:¡Hola, ${firstName}:name:!`
      : $localize`:@@tutor.greetingNoName:¡Hola!`;
  });

  /** The clock the wait between hints reads; it only ticks while there is one (7.4n1). */
  private readonly hintClock = createClock(() => this.hintSeconds() > 0);
  /** Seconds before another hint may be asked for; a teacher trying the exercise never waits. */
  protected readonly hintSeconds = computed(() =>
    this.preview() ? 0 : hintSecondsLeft(this.store.hintWaitEnd(), this.hintClock()),
  );

  /** What «Pedir pista» will give, said before asking; while it waits, why (7.4n1). */
  protected readonly hintTooltip = computed(() => {
    if (this.hintSeconds() > 0) {
      return $localize`:@@tutor.hintTooltip.wait:Antes de otra pista, prueba lo que te dijo la anterior.`;
    }
    const next = this.store.nextHintLevel();
    return this.store.hintLevel() === MAX_HINT_LEVEL
      ? $localize`:@@tutor.hintTooltip.max:Ya estás en el nivel más concreto: ${HINT_LEVELS[next].promise}:promise:`
      : $localize`:@@tutor.hintTooltip:Nivel ${next}:level:: ${HINT_LEVELS[next].promise}:promise:`;
  });

  /** A suggestion that fits the moment, and one about the statement. */
  protected readonly suggestions = computed(() => {
    // Without an attempt, the general conversation: those of its area
    if (!this.attempt) return (this.area as MascotArea).suggestions;
    switch (this.attempt.status()) {
      case 'passed':
        return [SUGGESTIONS.improve, SUGGESTIONS.statement];
      case 'tests_failed':
        return [SUGGESTIONS.failing, SUGGESTIONS.statement];
      default:
        return [SUGGESTIONS.start, SUGGESTIONS.statement];
    }
  });

  /**
   * Each turn with the day over the first of each day, and whether it got more help without a hint
   * being asked, for being stuck again (2.5d); with what it draws and the replies it suggests
   * (7.4k4b).
   */
  protected readonly items = computed(() => {
    let lastDay = '';
    const turns = this.store.turns();
    return turns.map((turn, index) => {
      const day = new Date(turn.createdAt).toDateString();
      const dayLabel = day === lastDay ? null : this.dayLabel(turn.createdAt);
      lastDay = day;
      return {
        turn,
        dayLabel,
        raised: raisesHintLevel(turn, turns.slice(0, index)),
        shown: shownOf(turn),
        replies: repliesOf(turn, index === turns.length - 1),
      };
    });
  });

  protected readonly callLabel = $localize`:@@call.start:Llamar al tutor`;
  protected readonly ongoingLabel = $localize`:@@call.ongoing:En llamada`;
  protected readonly preparingLabel = $localize`:@@call.preparing:Preparando el micrófono…`;
  /** Where the audio goes, said before the first call as before the first dictation (2.11). */
  protected readonly callNoticeOpen = signal(false);
  /** The voice could not be prepared for a call (7.4i6): said where the notices of a call go. */
  protected readonly callUnavailable = signal<VoiceStartFailure | null>(null);
  /**
   * «Llamar al tutor» is in sight with the voice off (7.4i6, D-154): pressing it turns the voice on and
   * the call starts, after the notice of the audio if it is due, once the browser is ready.
   */
  protected readonly callStart = voiceStart(
    this.voice.callReadiness,
    () => this.openCall(),
    (reason) => {
      this.call?.stopRinging();
      this.callUnavailable.set(reason);
    },
  );

  private readonly composer = viewChild<TutorComposer>('composer');
  private readonly callButton = viewChild('callButton', { read: ElementRef<HTMLElement> });
  private readonly conversation = viewChild.required<ElementRef<HTMLElement>>('conversation');

  /**
   * afterRenderEffect(): the boundary with the DOM, which scrolls the conversation (D-125). It is
   * reversed, so it stays at the bottom while an answer grows, and one taller than it would show its
   * end. Once an answer is whole, or when the panel opens with one, its start goes to the top if it
   * is out of sight. Answers come from the field, a hint, an action, the results and the call, and
   * the panel is drawn anew each time it opens: one effect covers them all. A field, not a
   * constructor, whose metadata no test would read.
   */
  private readonly showLatestAnswer = afterRenderEffect(() => {
    const id = this.store.latestAnswerId();
    if (id === null) return;
    const conversation = this.conversation().nativeElement;
    // Always drawn: the latest answer is a whole one of this visit
    const answer = conversation.querySelector(`[data-answer="${id}"]`) as HTMLElement;
    const top = offsetIn(conversation, answer) - conversation.scrollTop;
    if (top < 0 || top >= conversation.clientHeight) conversation.scrollTop += top;
  });

  /** Ready to write: the question field, or the conversation of a submitted attempt, to read it. */
  focusQuestion(): void {
    const composer = this.composer();
    if (composer) {
      composer.focus();
    } else {
      this.conversation().nativeElement.focus();
    }
  }

  /** What «Llamar al tutor» says on hover: the reason, where the browser cannot (7.4n7a). */
  protected callTooltip(call: VoiceCall): string {
    const unsupported = call.unsupported();
    if (call.active()) return this.ongoingLabel;
    if (unsupported) return UNSUPPORTED_REASONS[unsupported];
    return this.callStart.starting() ? this.preparingLabel : this.callLabel;
  }

  /** «Llamar al tutor»: with the voice off, it turns it on first (7.4i6). */
  protected startCall(): void {
    // «En llamada» and an unsupported call are disabled but reachable, so the click still arrives
    if (this.call?.active() || this.call?.unsupported() || this.callStart.starting()) return;
    this.callUnavailable.set(null);
    this.call?.ring();
    this.callStart.press();
  }

  /** The voice is ready: the first time the audio leaves the device, the notice first. */
  private openCall(): void {
    if (this.voice.needsAudioNotice()) {
      // The student reads the notice in silence, and the call starts after it with a click
      this.call?.stopRinging();
      this.callNoticeOpen.set(true);
    } else this.call?.start();
  }

  /** «Entendido»: not again for this student, and the call starts. */
  protected acceptCallNotice(): void {
    this.settings.setAudioNoticeSeen();
    this.callNoticeDone();
  }

  /** Accepted, or it recognises on this device now (7.4m): the call starts. */
  protected callNoticeDone(): void {
    this.callNoticeOpen.set(false);
    this.call?.start();
  }

  /** «Corregir»: what was said goes into the field, with the focus, to correct it and send it. */
  protected correctCall(call: VoiceCall, composer: TutorComposer): void {
    composer.insert(call.correct());
    composer.focus();
  }

  /** «Colgar»: the focus goes back to «Llamar al tutor», as the bar that had it is gone. */
  protected hangUp(): void {
    this.callStart.dismiss();
    this.call?.hangUp();
    afterNextRender(() => this.callButton()?.nativeElement.focus(), { injector: this.injector });
  }

  protected callNoticeMessage(notice: CallNotice | 'no-voice'): string {
    if (notice === 'no-voice') {
      return $localize`:@@call.noVoice:Tu navegador no tiene una voz en este idioma, así que no puedo llamarte. Puedes dictar o seguir escribiendo.`;
    }
    return notice === 'unstable'
      ? $localize`:@@call.unstable:La llamada se ha cortado: el micrófono se cierra solo. Puedes volver a llamar o seguir escribiendo.`
      : listenErrorMessage(notice, this.language);
  }

  protected errorMessage(turn: TutorTurn): string {
    return tutorErrorMessage(turn.error);
  }

  /** A question the app wrote for the student, from a suggestion. */
  protected ask(question: string): void {
    void this.store.ask(question, 'shortcut');
  }

  /** «¿Te ha ayudado?» (7.4i4): what the student says of an answer, or nothing to take it back. */
  protected rate(turn: TutorTurn, helpful: boolean | null): void {
    void this.store.rate(turn.id, helpful);
  }

  protected requestHint(): void {
    // The button is disabledInteractive, so it still receives the click: the wait is kept here
    if (this.hintSeconds() > 0) return;
    void this.store.requestHint();
  }

  /** «Escuchar» says that answer; «Parar» silences it. */
  protected toggleListen(turnId: string): void {
    if (this.speaker?.speakingTurnId() === turnId) this.speaker.stop();
    else this.speaker?.listen(turnId);
  }

  protected retry(turn: TutorTurn): void {
    void this.store.retry(turn.id);
  }

  /** The student pressed the button of an action of the tutor (2.5e). */
  protected runAction(turn: TutorTurn, index: number): void {
    void this.store.runAction(turn.id, index);
  }

  protected undoAction(turn: TutorTurn, index: number): void {
    void this.store.undoAction(turn.id, index);
  }

  private dayLabel(createdAt: string): string {
    return new Date(createdAt).toDateString() === new Date().toDateString()
      ? $localize`:@@tutor.today:Hoy`
      : formatDate(createdAt, 'longDate', this.locale);
  }
}

/** What a whole answer draws under it with `showData` (7.4k4b, D-149). */
function shownOf(turn: TutorTurn): readonly ToolRequest[] {
  return turn.status === 'done'
    ? turn.actions
        .filter((action) => action.call.name === TUTOR_TOOL.showData.name)
        .map((action) => action.call)
    : [];
}

/** The replies a whole answer suggests (`suggestReplies`, 7.4k4b); none if it suggests none. */
function repliesOf(turn: TutorTurn, last: boolean): readonly string[] {
  const suggested = turn.actions.find(
    (action) => action.call.name === TUTOR_TOOL.suggestReplies.name,
  );
  const replies =
    turn.status === 'done' && suggested
      ? (suggested.call.arguments['replies'] as readonly string[])
      : [];
  // A thumb down is worth something at once, not only to the teacher (7.4i4, D-152)
  return last && turn.helpful === false ? [...replies, ANOTHER_WAY] : replies;
}
