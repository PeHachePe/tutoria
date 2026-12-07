import { Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '../../core/i18n/language-service';
import { blockTitle } from '../../data/localized-text';
import type { BlockStats } from '../../data/stats-service';
import { BarChart, type ChartBar } from '../../shared/bar-chart/bar-chart';
import { averageHints, formatAverage, isRepresentative } from './history-figures';

const PERCENT = 100;

/**
 * The chart of the history (ficha 09, Figura 19): a bar per started block with its hints per
 * exercise, as tall as its share of the highest one, drawn by `BarChart`. The blocks fewer than half
 * the class worked on go in grey, and say so in text. The table «Bloque a bloque» of the page says
 * the same, with the rest of the figures.
 */
@Component({
  selector: 'app-hint-chart',
  imports: [BarChart],
  host: { class: 'flex flex-col gap-3' },
  template: `
    <!-- What the colours mean: nothing in the chart goes unexplained -->
    <ul class="flex flex-wrap gap-x-4 gap-y-1 text-label-medium text-on-surface-variant">
      <li class="flex items-center gap-1.5">
        <span
          class="size-3 rounded-sm bg-primary forced-color-adjust-none"
          aria-hidden="true"
        ></span>
        <span i18n="@@history.legend.trend">Cuenta para la tendencia</span>
      </li>
      @if (hasFew()) {
        <li class="flex items-center gap-1.5">
          <span
            class="size-3 rounded-sm bg-outline-variant forced-color-adjust-none"
            aria-hidden="true"
          ></span>
          <span i18n="@@history.legend.few">Menos de media clase: no cuenta</span>
        </li>
      }
    </ul>
    <app-bar-chart [bars]="bars()" [label]="label" />
  `,
})
export class HintChart {
  private readonly locale = inject(LanguageService).locale;

  /** The started blocks, in order. */
  readonly blocks = input.required<readonly BlockStats[]>();
  /** Students enrolled now. */
  readonly students = input.required<number>();

  protected readonly label = $localize`:@@history.chart.heading:Pistas por ejercicio, bloque a bloque`;

  /** Some block fewer than half the class worked on, in grey: the legend explains it. */
  protected readonly hasFew = computed(() =>
    this.blocks().some((stats) => !isRepresentative(stats, this.students())),
  );

  protected readonly bars = computed(() => {
    const blocks = this.blocks();
    const students = this.students();
    const highest = Math.max(0, ...blocks.map(averageHints));
    return blocks.map((stats): ChartBar => {
      const average = averageHints(stats);
      const title = blockTitle(stats.block, this.locale);
      const value = formatAverage(average, this.locale);
      const representative = isRepresentative(stats, students);
      return {
        id: stats.block.id,
        title: title.title,
        lang: title.locale === this.locale ? null : title.locale,
        value,
        height: highest ? (average / highest) * PERCENT : 0,
        tone: representative ? 'bg-primary' : 'bg-outline-variant',
        label: $localize`:@@history.chart.value:${value}:valor: pistas por ejercicio`,
        note: representative ? null : studentCount(stats.activeStudents),
      };
    });
  });
}

/** «1 alumno» or «3 alumnos»: who worked on a block greyed out. */
function studentCount(count: number): string {
  return count === 1
    ? $localize`:@@history.chart.fewOne:1 alumno`
    : $localize`:@@history.chart.fewMany:${count}:alumnos: alumnos`;
}
