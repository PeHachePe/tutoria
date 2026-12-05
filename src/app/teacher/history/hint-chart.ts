import { Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '../../core/i18n/language-service';
import { blockTitle } from '../../data/localized-text';
import type { BlockStats } from '../../data/stats-service';
import { averageHints, formatAverage, isRepresentative } from './history-figures';

const PERCENT = 100;

/**
 * The chart of the history (ficha 09, Figura 19): a bar per started block with its hints per
 * exercise, as tall as its share of the highest one. HTML with Tailwind, not SVG: a list a screen
 * reader reads as text. The blocks fewer than half the class worked on go in grey, and say so in
 * text. The table «Bloque a bloque» of the page says the same, with the rest of the figures.
 */
@Component({
  selector: 'app-hint-chart',
  host: { class: 'flex flex-col gap-3' },
  template: `
    <!-- What the colours and the highlighted column mean: nothing in the chart goes unexplained -->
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
    <!-- Focusable, as it scrolls sideways on a phone and the keyboard has to reach it -->
    <ol
      tabindex="0"
      class="flex justify-center-safe gap-3 overflow-x-auto rounded-md p-1 outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
      [attr.aria-label]="label"
    >
      @for (bar of bars(); track bar.id) {
        <li class="flex min-w-16 max-w-40 flex-1 flex-col items-center gap-1 pb-1">
          <!-- The title goes first, as it names the value, though it is drawn under the bar -->
          <span
            class="order-last line-clamp-2 text-center text-label-medium"
            [attr.lang]="bar.lang"
          >
            {{ bar.title }}<span class="sr-only">: {{ bar.label }}</span>
          </span>
          <!-- The value rides on its bar; the padding keeps room for it over the highest one -->
          <span class="flex h-46 w-full items-end pt-6" aria-hidden="true">
            <span
              data-testid="hint-bar"
              class="relative min-h-0.5 w-full rounded-t-md forced-color-adjust-none"
              [class]="bar.tone"
              [style.height.%]="bar.height"
            >
              <!-- Text in the colours the user forces, unlike its bar -->
              <span
                class="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-label-large text-on-surface forced-color-adjust-auto"
                >{{ bar.value }}</span
              >
            </span>
          </span>
          @if (!bar.representative) {
            <span
              class="order-last text-label-small text-on-surface-variant"
              i18n="@@history.chart.few"
              >{bar.students, plural, =1 {1 alumno} other {{{ bar.students }} alumnos}}</span
            >
          }
        </li>
      }
    </ol>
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
  protected readonly hasFew = computed(() => this.bars().some((bar) => !bar.representative));

  protected readonly bars = computed(() => {
    const blocks = this.blocks();
    const students = this.students();
    const highest = Math.max(0, ...blocks.map(averageHints));
    return blocks.map((stats) => {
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
        representative,
        students: stats.activeStudents,
        tone: representative ? 'bg-primary' : 'bg-outline-variant',
        label: $localize`:@@history.chart.value:${value}:valor: pistas por ejercicio`,
      };
    });
  });
}
