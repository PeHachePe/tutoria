import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { map } from 'rxjs';

import { AuthStore } from '../../auth/auth-store';
import { GUIDE_ANCHORS, GuideAnchor } from '../../core/guide/guide-anchor';
import { GuideStore } from '../../core/guide/guide-store';
import type { Exercise } from '../../data/exercise';
import { MASCOT_AREA, type MascotWelcome } from '../../mascot/mascot-area';
import { Mascot, type MascotMood } from '../../shared/mascot/mascot';
import type { Reaction } from '../../shared/reactions/reaction';
import { SettingsStore } from '../settings/settings-store';
import { callMood, callShown } from '../workspace/tutor/call-bar';
import {
  TUTOR_BUBBLE_ERROR,
  TutorBubble,
  type TutorBubbleState,
} from '../workspace/tutor/tutor-bubble';
import { TutorPanel } from '../workspace/tutor/tutor-panel';
import { TutorSpeaker } from '../workspace/tutor-speaker';
import { TutorStore } from '../workspace/tutor-store';
import { VoiceCall } from '../workspace/voice-call';

/** Phones: the open tutor takes the whole screen, as the tab of the workspace does (D-138). */
export const PHONE_QUERY = '(max-width: 639.98px)';

/** A question «Pregúntale al tutor» sent with the mascot folded (6.2d): thinking, or failed. */
export interface FoldedAsk {
  readonly state: 'thinking' | 'failed';
}

/**
 * The one floating mascot of the student (7.4k3, D-146), in the same corner and with the same size
 * everywhere: outside the exercises it opens the general conversation (ficha 15, D-138); in an
 * exercise, the tutor of its attempt when it floats (ficha 04, D-033), with the line of a call and
 * the «pensando» of «Pregúntale al tutor». Whichever `TutorStore` is in scope is its conversation.
 * Its parent keeps whether it is open, so entering or leaving an exercise leaves it as it was, and
 * the reactions over the screen. A new answer out of sight shows its dot and its bubble; the first
 * time, outside the exercises, a welcome without AI.
 */
@Component({
  selector: 'app-floating-tutor',
  imports: [GuideAnchor, Mascot, MatIcon, MatIconButton, MatTooltip, TutorBubble, TutorPanel],
  templateUrl: './floating-tutor.html',
})
export class FloatingTutor {
  /** Open over the page, or folded into the mascot. */
  readonly open = model(false);
  /** The question «Pregúntale al tutor» sent with the mascot folded, if any (6.2d). */
  readonly asked = model<FoldedAsk | null>(null);
  /** The reaction the folded mascot moves with (1.8): the parent plays it over the screen. */
  readonly reaction = input<Reaction | null>(null);
  /** The exercise, for the panel; none in the general conversation. */
  readonly exercise = input<Exercise>();
  /**
   * Its panel, drawn open, takes the focus to the question: the parent floated it from the column
   * (D-033). Opened by the student here, it always does; opened by the page, never.
   */
  readonly autofocus = input(false);
  /** «Fijar» the tutor in its column, on the wide screens of an exercise. */
  readonly dock = input<'none' | 'fix'>('none');
  /** A teacher trying the exercise (4.3e): its panel rates nothing (7.4i4). */
  readonly preview = input(false);
  readonly dockChange = output<void>();

  protected readonly store = inject(TutorStore);
  private readonly settings = inject(SettingsStore);
  /**
   * The welcome of the general conversation, the first time, if its area has one (D-138): the
   * student's; never in an exercise.
   */
  private readonly welcome = this.store.general ? inject(MASCOT_AREA).welcome : undefined;
  private readonly speaker = inject(TutorSpeaker, { optional: true });
  /** The call with the tutor (2.11): only in an exercise. */
  protected readonly call = inject(VoiceCall, { optional: true });
  private readonly guide = inject(GuideStore);
  private readonly privacyNoticeSeen = inject(AuthStore).privacyNoticeSeen;
  private readonly injector = inject(Injector);
  private readonly toggle = viewChild<ElementRef<HTMLElement>>('toggle');
  /**
   * Gone open (into an exercise, or docked), what it showed was seen: coming back, only what arrived
   * meanwhile is new. A field, not a constructor: with one, the coverage stops counting the function
   * Angular makes for the queries of the class as run.
   */
  private readonly seenOnDestroy = inject(DestroyRef).onDestroy(() => {
    if (this.open()) this.store.markAnswersSeen();
  });

  protected readonly phone = toSignal(
    inject(BreakpointObserver)
      .observe(PHONE_QUERY)
      .pipe(map((state) => state.matches)),
    { requireSync: true },
  );

  /** The id of the panel it controls: each conversation keeps the one it had (D-139). */
  protected readonly panelId = this.store.general ? 'general-tutor' : 'floating-tutor';
  /** The guided help points at the mascot of an exercise (2.12). */
  protected readonly anchor = this.store.general ? null : GUIDE_ANCHORS.tutorToggle;
  protected readonly openLabel = $localize`:@@workspace.openTutor:Abrir el tutor`;
  protected readonly closeLabel = $localize`:@@workspace.closeTutor:Cerrar el tutor`;
  protected readonly hangUpLabel = $localize`:@@call.hangUp:Colgar`;

  /** The student opened it here: its panel takes the focus. */
  private readonly openedHere = signal(false);
  protected readonly focusPanel = computed(() => this.autofocus() || this.openedHere());

  /** The answer whose bubble the student closed: its dot stays, and the next answer shows again. */
  private readonly closedAnswerId = signal<string | null>(null);

  protected readonly unread = computed(() => {
    const latest = this.store.latestAnswerId();
    return !this.open() && latest !== null && latest !== this.store.seenAnswerId();
  });

  /** The dot is only drawn: the name of the mascot says it too (7.1a3). */
  protected readonly toggleName = computed(() => {
    if (this.open()) return this.closeLabel;
    return this.unread()
      ? $localize`:@@workspace.openTutorUnread:Abrir el tutor, respuesta nueva`
      : this.openLabel;
  });

  /**
   * Folded, a line over the mascot says where the call is (2.11): what is being understood, the
   * sentence the tutor says or the name of the state. It takes the place of the bubble of the answer,
   * which would say the same.
   */
  protected readonly callLine = computed(() => {
    const call = this.call;
    const state = call?.state();
    if (!call || !state) return null;
    const shown = callShown(state, call.microphoneOpen());
    const said =
      state === 'hearing'
        ? this.call?.heard()
        : state === 'speaking'
          ? this.speaker?.saying()
          : undefined;
    return { ...shown, text: said || shown.label };
  });

  /**
   * The bubble beside the folded mascot (ficha 04, D-064): «pensando» from the moment the shortcut
   * asks until the answer is whole, then the answer, or why it did not arrive. Outside the exercises,
   * the first time and with no conversation yet, the welcome (D-138), which no AI writes: it waits
   * for the notice on the data (RF-07) and for the welcome of the guided help (2.12) with its tour,
   * never two at once.
   */
  protected readonly bubble = computed<{
    readonly state: TutorBubbleState;
    readonly text: string;
    readonly welcome: boolean;
  } | null>(() => {
    if (this.open()) return null;
    switch (this.asked()?.state) {
      case 'thinking':
        return { state: 'thinking', text: '', welcome: false };
      case 'failed':
        return { state: 'error', text: '', welcome: false };
    }
    if (this.unread() && this.store.latestAnswerId() !== this.closedAnswerId()) {
      return { state: 'answer', text: this.store.announcement(), welcome: false };
    }
    const welcome = this.welcome;
    const welcoming =
      welcome !== undefined &&
      !welcome.seen() &&
      this.store.turns().length === 0 &&
      !this.store.loading() &&
      !this.store.loadError() &&
      this.privacyNoticeSeen() &&
      this.guide.loaded() &&
      !this.guide.welcomeDue() &&
      !this.guide.running();
    return welcoming ? { state: 'answer', text: welcome.text, welcome: true } : null;
  });

  /** Folded, the panel's own announcer is not in the page: this one says each bubble once. */
  protected readonly bubbleAnnouncement = computed(() => {
    const shown = this.bubble();
    switch (shown?.state) {
      case 'thinking':
        // In a call, its line already says «Pensando…»
        return this.callLine() ? '' : $localize`:@@tutor.bubble.thinking:El tutor está pensando…`;
      case 'error':
        return TUTOR_BUBBLE_ERROR;
      default:
        return shown?.text ?? '';
    }
  });

  /**
   * Open, it sticks its tongue out (1.1b); in a call, the face of its state; it moves its tongue
   * while the tutor speaks aloud and tilts its head while the tutor thinks.
   */
  protected readonly mood = computed<MascotMood>(() => {
    if (this.open()) return 'chat';
    const call = this.call?.state();
    if (call) return callMood(call);
    if (this.speaker?.speakingTurnId()) return 'speaking';
    return this.store.answering() ? 'thinking' : 'idle';
  });

  /** It moves with each new answer, unless the reactions are off (1.8). */
  protected readonly mascotReaction = computed(() =>
    this.settings.reactions() === 'off' ? null : this.reaction(),
  );

  /** Opens the tutor with the focus on the question, or folds it with the focus on the mascot. */
  protected toggleOpen(): void {
    if (this.open()) {
      this.close();
      return;
    }
    this.store.markAnswersSeen();
    this.asked.set(null);
    this.openedHere.set(true);
    this.open.set(true);
    // Once the user has opened it, the welcome has nothing to say
    if (this.welcome && !this.welcome.seen()) this.welcome.markSeen();
  }

  /** «Minimizar», the mascot or Esc: folded, with the focus back on the mascot. */
  protected close(): void {
    this.store.markAnswersSeen();
    this.asked.set(null);
    this.open.set(false);
    this.focusToggle();
  }

  /** Esc folds it, unless it is dropping what the student was saying in a call. */
  protected escape(): void {
    if (this.call?.state() !== 'hearing') this.close();
  }

  /** «Cerrar el aviso»: an answer keeps its dot; the welcome does not show again. */
  protected closeBubble(welcome: boolean): void {
    // Only the welcome of the area shows as one
    if (welcome) (this.welcome as MascotWelcome).markSeen();
    else this.closedAnswerId.set(this.store.latestAnswerId());
    this.asked.set(null);
    this.focusToggle();
  }

  /** «Colgar» beside the folded mascot: the focus goes to the mascot, as the line is gone. */
  protected hangUp(): void {
    this.call?.hangUp();
    this.focusToggle();
  }

  private focusToggle(): void {
    afterNextRender(() => this.toggle()?.nativeElement.focus(), { injector: this.injector });
  }
}
