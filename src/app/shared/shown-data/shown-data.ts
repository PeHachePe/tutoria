import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';

import type { ToolRequest } from '../../data/tutor';
import { BarChart } from '../bar-chart/bar-chart';
import { DataTable } from '../data-table/data-table';
import { PieChart } from '../pie-chart/pie-chart';
import { ProgressCard } from '../progress-card/progress-card';
import { dataView } from './data-view';

let nextId = 0;

/**
 * What a `showData` of the tutor draws under its answer (7.4k4b, D-149): the card of the progress, a
 * chart or a table, with the data of its query, in a figure with its title. The panel of the tutor
 * and the reports of the administration draw it. Data it cannot read draw nothing.
 */
@Component({
  selector: 'app-shown-data',
  imports: [BarChart, DataTable, PieChart, ProgressCard],
  host: { class: 'block' },
  template: `
    @if (view(); as view) {
      <figure
        class="flex flex-col gap-2 rounded-xl border border-outline-variant bg-surface p-3"
        [attr.aria-labelledby]="titleId"
      >
        <figcaption [id]="titleId" class="text-label-large text-on-surface">
          {{ view.title }}
        </figcaption>
        @switch (view.kind) {
          @case ('progress') {
            <app-progress-card [total]="view.total" [subjects]="view.subjects" />
          }
          @case ('bar') {
            <app-bar-chart [bars]="view.bars" [label]="view.title" />
          }
          @case ('table') {
            <app-data-table [columns]="view.columns" [rows]="view.rows" [label]="view.title" />
          }
          @default {
            <app-pie-chart
              [slices]="view.slices"
              [donut]="view.kind === 'donut'"
              [label]="view.title"
            />
          }
        }
      </figure>
    }
  `,
})
export class ShownData {
  /** The `showData` of the answer, with its data. */
  readonly call = input.required<ToolRequest>();

  private readonly locale = inject(LOCALE_ID);
  protected readonly titleId = `shown-data-${nextId++}`;
  protected readonly view = computed(() => dataView(this.call(), this.locale));
}
