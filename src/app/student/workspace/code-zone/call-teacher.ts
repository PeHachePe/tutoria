import { Component, computed, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';

import { GUIDE_ANCHORS, GuideAnchor } from '../../../core/guide/guide-anchor';
import { HELP_REASONS, type HelpReason } from '../../../data/process-event';
import { pendingCall } from '../../../shared/pending-call';
import { AttemptStore } from '../attempt-store';
import { BrowserSignals } from '../browser-signals';
import { TutorStore } from '../tutor-store';

/** What the student picks when calling, in their own words. */
const REASON_LABELS: Record<HelpReason, string> = {
  statement: $localize`:@@callTeacher.reason.statement:No entiendo el enunciado`,
  failing: $localize`:@@callTeacher.reason.failing:Mi código falla y no sé por qué`,
  tutor: $localize`:@@callTeacher.reason.tutor:Lo que me dice el tutor no me ayuda`,
  other: $localize`:@@callTeacher.reason.other:Otra cosa`,
};

/**
 * «Llamar al profesor» (7.4h3): the student raises their hand with why, from a closed list, and
 * goes first in the queue of the live panel until they take it back, submit or the teacher marks
 * them as attended. Only on an attempt open for changes, as every browser signal.
 */
@Component({
  selector: 'app-call-teacher',
  imports: [GuideAnchor, MatButton, MatIcon, MatMenu, MatMenuItem, MatMenuTrigger],
  template: `
    @if (call(); as waiting) {
      <p
        [appGuideAnchor]="anchors.callTeacher"
        class="flex items-center gap-1 rounded-full bg-warning-container py-1 ps-3 pe-1 text-label-large text-on-warning-container"
      >
        <mat-icon class="size-5! text-[1.25rem]!" aria-hidden="true">front_hand</mat-icon>
        <span i18n="@@callTeacher.waiting">Has llamado al profesor</span>
        <button matButton type="button" class="h-8!" (click)="signals.cancelCall()">
          <span i18n="@@callTeacher.cancel">Ya no hace falta</span>
        </button>
      </p>
    } @else {
      <button
        matButton="outlined"
        type="button"
        [appGuideAnchor]="anchors.callTeacher"
        [matMenuTriggerFor]="reasonsMenu"
      >
        <mat-icon>front_hand</mat-icon>
        <span i18n="@@callTeacher.call">Llamar al profesor</span>
      </button>
      <mat-menu #reasonsMenu="matMenu">
        <p
          class="px-4 pt-2 pb-1 text-label-medium text-on-surface-variant"
          i18n="@@callTeacher.why"
        >
          ¿Para qué lo necesitas?
        </p>
        @for (reason of reasons; track reason) {
          <button mat-menu-item type="button" (click)="signals.callTeacher(reason)">
            {{ labels[reason] }}
          </button>
        }
      </mat-menu>
    }
    <span class="sr-only" aria-live="polite">{{ announcement() }}</span>
  `,
  host: { class: 'contents' },
})
export class CallTeacher {
  protected readonly anchors = GUIDE_ANCHORS;
  private readonly store = inject(AttemptStore);
  private readonly tutor = inject(TutorStore);
  protected readonly signals = inject(BrowserSignals);

  protected readonly reasons = HELP_REASONS;
  protected readonly labels = REASON_LABELS;

  /** The call waiting, from what was loaded and what this visit did. */
  protected readonly call = computed(() => {
    const attemptId = this.store.attempt()?.id;
    if (!attemptId || !this.store.editable()) return null;
    return pendingCall(
      [...this.tutor.loadedEvents(), ...this.signals.calls()].filter(
        (event) => event.attemptId === attemptId,
      ),
    );
  });

  protected readonly announcement = computed(() =>
    this.call()
      ? $localize`:@@callTeacher.announced:Has llamado al profesor. Te verá en su lista.`
      : '',
  );
}
