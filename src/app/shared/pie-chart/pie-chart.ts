import { Component, input } from '@angular/core';

import type { Slice } from '../shown-data/data-view';

/**
 * The parts of a whole as a pie or a ring (7.4k4b, D-149): an SVG, decorative, and its legend, a
 * list with the label, the value and the share of each part, which is what a screen reader reads.
 * Each slice is a circle stroked along its share (`pathLength` 100), so no arc is computed.
 */
@Component({
  selector: 'app-pie-chart',
  host: { class: 'flex flex-wrap items-center gap-4' },
  template: `
    <svg
      viewBox="0 0 100 100"
      class="size-28 shrink-0 -rotate-90 forced-color-adjust-none"
      aria-hidden="true"
    >
      @for (slice of slices(); track slice.id) {
        <circle
          data-testid="chart-slice"
          cx="50"
          cy="50"
          fill="none"
          pathLength="100"
          [attr.r]="donut() ? 40 : 25"
          [attr.stroke-width]="donut() ? 16 : 50"
          [attr.stroke-dasharray]="slice.length + ' ' + (100 - slice.length)"
          [attr.stroke-dashoffset]="-slice.offset"
          [class]="slice.stroke"
        />
      }
    </svg>
    <ul class="flex min-w-52 flex-1 flex-col gap-1 text-body-medium" [attr.aria-label]="label()">
      @for (slice of slices(); track slice.id) {
        <li class="flex items-center gap-2">
          <span
            class="size-3 shrink-0 rounded-full forced-color-adjust-none"
            [class]="slice.swatch"
            aria-hidden="true"
          ></span>
          <!-- The separators only for a screen reader, which would read the figures together -->
          <span class="flex-1">{{ slice.label }}<span class="sr-only">: </span></span>
          <span class="tabular-nums">{{ slice.value }}<span class="sr-only">, </span></span>
          <span class="w-12 text-end text-on-surface-variant tabular-nums">{{
            slice.percent
          }}</span>
        </li>
      }
    </ul>
  `,
})
export class PieChart {
  readonly slices = input.required<readonly Slice[]>();
  /** A ring instead of a pie: the same parts, with a hole in the middle. */
  readonly donut = input(false);
  /** The name of the legend: what the parts are of. */
  readonly label = input.required<string>();
}
