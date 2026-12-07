import { Component, computed, inject, input } from '@angular/core';

import { LanguageService } from '../../core/i18n/language-service';
import { blockTitle } from '../../data/localized-text';
import type { StudentBlockRecord } from '../../data/stats-service';
import { BarChart, type ChartBar } from '../../shared/bar-chart/bar-chart';
import { formatAverage } from '../history/history-figures';
import { blockFigures, hintsPerExercise } from './student-figures';

const PERCENT = 100;

/**
 * The evolution of a student (ficha 14): a bar per block they started with the hints they asked for
 * per exercise, as the chart of the history reads a group, and under each one how many of its
 * exercises they solved. Only their own figures: nothing compares them with the class (D-054).
 */
@Component({
  selector: 'app-student-chart',
  imports: [BarChart],
  template: `<app-bar-chart [bars]="bars()" [label]="label" />`,
})
export class StudentChart {
  private readonly locale = inject(LanguageService).locale;

  /** The blocks of the group with exercises for the student, in order. */
  readonly blocks = input.required<readonly StudentBlockRecord[]>();

  protected readonly label = $localize`:@@student.chart.heading:Sus pistas por ejercicio, bloque a bloque`;

  protected readonly bars = computed(() => {
    const started = this.blocks()
      .map((record) => ({ record, figures: blockFigures(record) }))
      .filter(({ figures }) => figures.started > 0);
    const highest = Math.max(0, ...started.map(({ figures }) => hintsPerExercise(figures)));
    return started.map(({ record, figures }): ChartBar => {
      const average = hintsPerExercise(figures);
      const title = blockTitle(record.block, this.locale);
      const value = formatAverage(average, this.locale);
      const solved = $localize`:@@student.chart.solved:${figures.solved}:superados: de ${figures.exercises}:total: superados`;
      return {
        id: record.block.id,
        title: title.title,
        lang: title.locale === this.locale ? null : title.locale,
        value,
        height: highest ? (average / highest) * PERCENT : 0,
        tone: 'bg-primary',
        label: $localize`:@@history.chart.value:${value}:valor: pistas por ejercicio`,
        note: solved,
      };
    });
  });
}
