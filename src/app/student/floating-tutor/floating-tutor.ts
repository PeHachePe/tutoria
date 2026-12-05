import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatTooltip } from '@angular/material/tooltip';
import { map } from 'rxjs';

import { AuthStore } from '../../auth/auth-store';
import { GuideStore } from '../../core/guide/guide-store';
import { Mascot, type MascotMood } from '../../shared/mascot/mascot';
import { ReactionOverlay } from '../../shared/reactions/reaction-overlay';
import { SettingsStore } from '../settings/settings-store';
import { TutorBubble } from '../workspace/tutor/tutor-bubble';
import { TutorPanel } from '../workspace/tutor/tutor-panel';
import { TutorSpeaker } from '../workspace/tutor-speaker';
import { TutorStore } from '../workspace/tutor-store';

/** Phones: the open tutor takes the whole screen, as the tab of the workspace does (D-138). */
export const PHONE_QUERY = '(max-width: 639.98px)';

/**
 * The mascot of the whole area of the student (7.4k, ficha 15, D-138): folded at the bottom right,
 * it opens the general conversation over the page, as the floating tutor of the workspace does
 * (ficha 04). A new answer out of sight shows its dot and its bubble; the first time, a welcome
 * without AI. Never in the workspace, which has the tutor of its exercise (until step 7.4k3).
 */
@Component({
  selector: 'app-floating-tutor',
  imports: [Mascot, MatTooltip, ReactionOverlay, TutorBubble, TutorPanel],
  templateUrl: './floating-tutor.html',
})
export class FloatingTutor {
  protected readonly store = inject(TutorStore);
  private readonly settings = inject(SettingsStore);
  private readonly speaker = inject(TutorSpeaker, { optional: true });
  private readonly guide = inject(GuideStore);
  private readonly privacyNoticeSeen = inject(AuthStore).privacyNoticeSeen;
  private readonly injector = inject(Injector);

  protected readonly phone = toSignal(
    inject(BreakpointObserver)
      .observe(PHONE_QUERY)
      .pipe(map((state) => state.matches)),
    { requireSync: true },
  );

  protected readonly open = signal(false);
  protected readonly openLabel = $localize`:@@workspace.openTutor:Abrir el tutor`;
  protected readonly closeLabel = $localize`:@@workspace.closeTutor:Cerrar el tutor`;
  /** Its bubble only ever shows an answer, or the welcome: nothing asks from the folded mascot. */
  protected readonly answerState = 'answer';
  protected readonly welcomeText = $localize`:@@mascot.welcome:¿Te ayudo a elegir ejercicio?`;

  private readonly toggle = viewChild<ElementRef<HTMLElement>>('toggle');
  private readonly panel = viewChild<TutorPanel>('panel');

  /** The last answer the student had in sight, by its id. */
  private readonly seenAnswerId = signal<string | null>(null);
  /** The answer whose bubble the student closed: its dot stays, and the next answer shows again. */
  private readonly closedAnswerId = signal<string | null>(null);

  protected readonly unread = computed(() => {
    const latest = this.store.latestAnswerId();
    return !this.open() && latest !== null && latest !== this.seenAnswerId();
  });

  /** The dot is only drawn: the name of the mascot says it too (7.1a3). */
  protected readonly toggleName = computed(() => {
    if (this.open()) return this.closeLabel;
    return this.unread()
      ? $localize`:@@workspace.openTutorUnread:Abrir el tutor, respuesta nueva`
      : this.openLabel;
  });

  /**
   * The bubble beside the folded mascot: a new answer, or, the first time and with no conversation
   * yet, the welcome (D-138), which no AI writes. It waits for the notice on the data (RF-07) and
   * for the welcome of the guided help (2.12) with its tour: never two at once.
   */
  protected readonly bubble = computed<{ readonly text: string; readonly welcome: boolean } | null>(
    () => {
      if (this.open()) return null;
      if (this.unread() && this.store.latestAnswerId() !== this.closedAnswerId()) {
        return { text: this.store.announcement(), welcome: false };
      }
      const welcome =
        !this.settings.mascotWelcomeSeen() &&
        this.store.turns().length === 0 &&
        !this.store.loading() &&
        !this.store.loadError() &&
        this.privacyNoticeSeen() &&
        this.guide.loaded() &&
        !this.guide.welcomeDue() &&
        !this.guide.running();
      return welcome ? { text: this.welcomeText, welcome: true } : null;
    },
  );

  /** Folded, the panel's own announcer is not in the page: this one says each new bubble once. */
  protected readonly bubbleAnnouncement = computed(() => this.bubble()?.text ?? '');

  /** Open, it sticks its tongue out; it tilts its head while the tutor thinks, and speaks aloud. */
  protected readonly mood = computed<MascotMood>(() => {
    if (this.open()) return 'chat';
    if (this.speaker?.speakingTurnId()) return 'speaking';
    return this.store.answering() ? 'thinking' : 'idle';
  });

  /** It moves with each new answer, unless the reactions are off (1.8). */
  protected readonly mascotReaction = computed(() =>
    this.settings.reactions() === 'off' ? null : this.store.reaction(),
  );
  protected readonly reactionMode = this.settings.reactions;
  protected readonly reactionEmojis = this.settings.reactionEmojis;

  /** Opens the tutor with the focus on the question, or folds it with the focus on the mascot. */
  protected toggleOpen(): void {
    if (this.open()) {
      this.close();
      return;
    }
    this.seenAnswerId.set(this.store.latestAnswerId());
    this.open.set(true);
    // Once the student has opened it, the welcome has nothing to say
    if (!this.settings.mascotWelcomeSeen()) this.settings.setMascotWelcomeSeen();
    afterNextRender(() => this.panel()?.focusQuestion(), { injector: this.injector });
  }

  /** «Minimizar», the mascot or Esc: folded, with the focus back on the mascot. */
  protected close(): void {
    this.seenAnswerId.set(this.store.latestAnswerId());
    this.open.set(false);
    afterNextRender(() => this.toggle()?.nativeElement.focus(), { injector: this.injector });
  }

  /** «Cerrar el aviso»: an answer keeps its dot; the welcome does not show again. */
  protected closeBubble(welcome: boolean): void {
    if (welcome) this.settings.setMascotWelcomeSeen();
    else this.closedAnswerId.set(this.store.latestAnswerId());
    afterNextRender(() => this.toggle()?.nativeElement.focus(), { injector: this.injector });
  }
}
