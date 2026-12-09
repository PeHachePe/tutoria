import { Component, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';

/**
 * «¿Te ha ayudado?» (7.4i4, D-152): under an answer of the tutor, a thumb up and a thumb down. The
 * student says whether it helped them, changes their mind or takes it back by pressing again, and
 * their teacher reads it as formative data: which hints work and who the tutor is not reaching.
 * Two buttons with `aria-pressed`, not a radio group: the rating can be undone, and each one says
 * on its own what it does.
 */
@Component({
  selector: 'app-answer-rating',
  imports: [MatIcon, MatTooltip],
  template: `
    <div class="flex items-center gap-1" role="group" [attr.aria-label]="groupLabel">
      <!-- Only under the answer the student is looking at: the gesture has to be learnt once -->
      @if (ask()) {
        <span class="text-label-small text-on-surface-variant" i18n="@@rating.ask"
          >¿Te ha ayudado?</span
        >
      }
      <button
        type="button"
        class="inline-grid min-h-6 place-items-center rounded-full px-1.5 text-primary outline-offset-2 hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
        [attr.aria-pressed]="helpful() === true"
        [attr.aria-label]="yesLabel"
        [matTooltip]="yesLabel"
        (click)="pick(true)"
      >
        <mat-icon
          class="size-4! text-[1rem]!"
          [class]="helpful() === true ? chosen : ''"
          aria-hidden="true"
          >thumb_up</mat-icon
        >
      </button>
      <button
        type="button"
        class="inline-grid min-h-6 place-items-center rounded-full px-1.5 text-primary outline-offset-2 hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
        [attr.aria-pressed]="helpful() === false"
        [attr.aria-label]="noLabel"
        [matTooltip]="noLabel"
        (click)="pick(false)"
      >
        <mat-icon
          class="size-4! text-[1rem]!"
          [class]="helpful() === false ? chosen : ''"
          aria-hidden="true"
          >thumb_down</mat-icon
        >
      </button>
      @if (failed()) {
        <span class="text-label-small text-error" role="alert" i18n="@@rating.failed"
          >No se pudo guardar</span
        >
      }
    </div>
  `,
})
export class AnswerRating {
  /** What the student said of the answer; none while they say nothing. */
  readonly helpful = input<boolean>();
  /** Whether the question shows in words, which only the latest answer does. */
  readonly ask = input(false);
  /** The rating did not reach the server, and what shows is what was saved. */
  readonly failed = input(false);

  /** The new rating, or null when the student takes it back by pressing the same thumb. */
  readonly rated = output<boolean | null>();

  /** The chosen thumb is filled, so it does not depend on colour alone (WCAG 1.4.1). */
  protected readonly chosen = "[font-variation-settings:'FILL'_1]";
  /** The group says what the two buttons are for, and who ends up reading it. */
  protected readonly groupLabel = $localize`:@@rating.group:¿Te ha ayudado? Lo verá tu docente.`;
  protected readonly yesLabel = $localize`:@@rating.yes:Sí, me ha ayudado`;
  protected readonly noLabel = $localize`:@@rating.no:No me ha ayudado`;

  protected pick(helpful: boolean): void {
    this.rated.emit(this.helpful() === helpful ? null : helpful);
  }
}
