import { Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

import { LanguageService } from '../../core/i18n/language-service';
import type { DeadlineStats } from '../../data/stats-service';
import { DueLabel } from '../../shared/due-label/due-label';
import { missingNames } from '../history/block-deadlines';

/** Days before and after now a due date is reminded of in Bloques (D-073). */
export const RECENT_DEADLINE_DAYS = 14;
const DAY_MS = 86_400_000;

/** A due date near enough to now to remind of: a date months away says nothing yet. */
export function isRecentDeadline({ dueAt }: DeadlineStats, now: number): boolean {
  return Math.abs(Date.parse(dueAt) - now) <= RECENT_DEADLINE_DAYS * DAY_MS;
}

/**
 * The reminder of a due date in Bloques, where the teacher sets them (D-073): how many students
 * submitted everything and who is missing, by name and in sight (D-054). It describes, never judges.
 */
@Component({
  selector: 'app-deadline-reminder',
  imports: [DueLabel, MatIcon],
  template: `
    <mat-icon class="mt-0.5 size-5! shrink-0 text-[1.25rem]!" aria-hidden="true">event</mat-icon>
    <div class="flex min-w-0 flex-col gap-0.5">
      <p class="flex flex-wrap gap-x-1 text-label-large" ngPreserveWhitespaces>
        <span i18n="@@blocks.reminder.heading">Entrega:</span>
        <app-due-label [dueAt]="deadline().dueAt" />
      </p>
      @if (nobody()) {
        <p class="text-body-medium" i18n="@@history.deadline.nobody">Nadie ha entregado todavía</p>
      } @else if (missing()) {
        <p class="text-body-medium" ngPreserveWhitespaces>
          <span i18n="@@blocks.reminder.complete"
            >{{ complete() }} de {{ students() }} lo han entregado todo</span
          >
          <span aria-hidden="true">·</span>
          <span
            class="font-medium text-on-surface"
            i18n="@@history.deadline.missing"
            >{deadline().missing.length, plural,
              =1 {Falta 1:}
              other {Faltan {{ deadline().missing.length }}:}
            }</span
          >
          {{ missing() }}
        </p>
      } @else {
        <p class="text-body-medium" i18n="@@blocks.reminder.all">Todos lo han entregado</p>
      }
    </div>
  `,
  host: {
    class: 'flex gap-2 rounded-xl bg-surface-container px-3 py-2 text-on-surface-variant',
  },
})
export class DeadlineReminder {
  private readonly locale = inject(LanguageService).locale;

  readonly deadline = input.required<DeadlineStats>();
  /** Students enrolled now. */
  readonly students = input.required<number>();

  protected readonly complete = computed(() => this.students() - this.deadline().missing.length);
  /** Nothing arrived: a list of the whole class would say nothing more. */
  protected readonly nobody = computed(() => this.deadline().onTime + this.deadline().late === 0);
  protected readonly missing = computed(() => missingNames(this.deadline(), this.locale));
}
