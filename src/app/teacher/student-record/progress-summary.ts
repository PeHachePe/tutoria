import { Component, computed, inject, input } from '@angular/core';

import { LanguageService } from '../../core/i18n/language-service';
import { exerciseText } from '../../data/localized-text';
import type { StudentGroupRecord } from '../../data/stats-service';
import { BAR_SEGMENTS, type BarSegment, LiveBar } from '../live/live-bar';
import { progressOf } from './student-figures';

/** The most titles a segment of the bar names when hovered: the rest are «y N más». */
const NAMED_TITLES = 3;

/**
 * The progress of a student in a group (ficha 14): how many exercises they solved and submitted,
 * and the bar of the live panel with a segment per status, as wide as its share of the exercises
 * (D-070). The bar is a drawing: the legend under it says each count in text.
 */
@Component({
  selector: 'app-progress-summary',
  imports: [LiveBar],
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let figures = progress();
    <p class="flex flex-wrap gap-x-2 text-body-large" ngPreserveWhitespaces>
      <span class="font-medium" i18n="@@student.progress.solved"
        >{{ figures.solved }} de {{ figures.total }} ejercicios superados</span
      >
      <span aria-hidden="true">·</span>
      <span i18n="@@student.progress.submitted">{figures.counts.submitted, plural,
        =1 {1 entregado}
        other {{{ figures.counts.submitted }} entregados}
      }</span>
    </p>
    <app-live-bar [segments]="segments()" />
    <ul class="flex flex-wrap gap-x-4 gap-y-1 text-label-medium text-on-surface-variant">
      @for (part of legend(); track part.status) {
        <li class="flex items-center gap-1.5">
          <span
            class="size-3 rounded-sm forced-color-adjust-none"
            [class]="part.tone"
            aria-hidden="true"
          ></span>
          <span>{{ part.label }}: {{ part.count }}</span>
        </li>
      }
    </ul>
  `,
})
export class ProgressSummary {
  private readonly locale = inject(LanguageService).locale;

  readonly group = input.required<StudentGroupRecord>();

  protected readonly progress = computed(() => progressOf(this.group()));

  /** Hovering a segment names its exercises, as the live panel names its students. */
  protected readonly segments = computed((): BarSegment[] => {
    const exercises = this.group().blocks.flatMap((block) => block.exercises);
    return BAR_SEGMENTS.map(({ status }) => {
      const titles = exercises
        .filter((entry) => (entry.attempt?.status ?? 'not_started') === status)
        .map((entry) => exerciseText(entry.exercise, this.locale).title);
      return { status, count: titles.length, names: namesOf(titles, this.locale) };
    });
  });

  /**
   * The statuses with some exercise, in the order the bar draws them from the left, and those not
   * started, its empty track, at the end.
   */
  protected readonly legend = computed(() => {
    const counts = this.progress().counts;
    const [notStarted, ...drawn] = BAR_SEGMENTS;
    return [...drawn, notStarted]
      .map(({ status, tone, label }) => ({ status, tone, label, count: counts[status] }))
      .filter(({ count }) => count > 0);
  });
}

/** «Suma, Tabla, Vocales y 2 más». */
function namesOf(titles: readonly string[], locale: string): string {
  const shown = titles.slice(0, NAMED_TITLES);
  const rest = titles.length - shown.length;
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(
    rest > 0 ? [...shown, $localize`:@@student.progress.more:${rest}:resto: más`] : shown,
  );
}
