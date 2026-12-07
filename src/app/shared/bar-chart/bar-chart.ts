import { Component, input } from '@angular/core';

/** A bar of the chart, with everything it shows and says. */
export interface ChartBar {
  readonly id: string;
  /** Drawn under the bar, and read first. */
  readonly title: string;
  /** The language of the title when it is not that of the interface. */
  readonly lang: string | null;
  /** The value drawn on the bar, such as «1,1». */
  readonly value: string;
  /** Its height, from 0 to 100: its share of the highest bar. */
  readonly height: number;
  /** Its colour: a background token, such as `bg-primary`. */
  readonly tone: string;
  /** What a screen reader hears after the title: the value with its unit. */
  readonly label: string;
  /** A line under the title, in sight and read, such as «1 alumno»; null without one. */
  readonly note: string | null;
}

/**
 * A bar per item, as tall as its share of the highest one, with its value on it and its title under
 * it (ficha 09, ficha 14). HTML with Tailwind, not SVG nor a library: a list a screen reader reads as
 * text, with the bars and the values drawn on them decorative. The history and the student page
 * draw it, each with its bars and its legend, and so does the tutor under an answer (7.4k4b).
 */
@Component({
  selector: 'app-bar-chart',
  host: { class: 'block' },
  template: `
    <!-- Focusable, as it scrolls sideways on a phone and the keyboard has to reach it. Positioned,
         so the hidden texts of its bars scroll with it instead of widening the page (7.4k4b) -->
    <ol
      tabindex="0"
      class="relative flex justify-center-safe gap-3 overflow-x-auto rounded-md p-1 outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
      [attr.aria-label]="label()"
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
              data-testid="chart-bar"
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
          @if (bar.note) {
            <span class="order-last text-center text-label-small text-on-surface-variant">{{
              bar.note
            }}</span>
          }
        </li>
      }
    </ol>
  `,
})
export class BarChart {
  readonly bars = input.required<readonly ChartBar[]>();
  /** The name of the list: what the chart measures. */
  readonly label = input.required<string>();
}
