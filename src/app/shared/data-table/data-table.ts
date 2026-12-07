import { Component, input } from '@angular/core';

import type { TableColumn } from '../shown-data/data-view';

/**
 * Rows to read in a narrow place, such as the panel of the tutor (7.4k4b, D-149): a native table with
 * its caption, the figures aligned to the end. It scrolls sideways when it does not fit, and is
 * focusable for the keyboard to reach what is hidden.
 */
@Component({
  selector: 'app-data-table',
  host: { class: 'block' },
  template: `
    <div
      tabindex="0"
      role="region"
      class="overflow-x-auto rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
      [attr.aria-label]="label()"
    >
      <table class="w-full border-collapse text-body-small">
        <caption class="sr-only">
          {{
            label()
          }}
        </caption>
        <thead>
          <tr class="border-b border-outline-variant">
            @for (column of columns(); track $index) {
              <th
                scope="col"
                class="px-2 py-1 text-label-medium whitespace-nowrap text-on-surface-variant"
                [class]="column.numeric ? 'text-end' : 'text-start'"
              >
                {{ column.label }}
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track $index) {
            <tr class="border-b border-outline-variant last:border-b-0">
              @for (cell of row; track $index; let first = $first) {
                @if (first) {
                  <th scope="row" class="min-w-28 px-2 py-1 text-start font-normal">{{ cell }}</th>
                } @else {
                  <td
                    class="px-2 py-1"
                    [class]="columns()[$index].numeric ? 'text-end tabular-nums' : 'text-start'"
                  >
                    {{ cell }}
                  </td>
                }
              }
            </tr>
          } @empty {
            <tr>
              <td
                class="px-2 py-2 text-on-surface-variant"
                [attr.colspan]="columns().length"
                i18n="@@dataTable.empty"
              >
                No hay nada que enseñar.
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class DataTable {
  readonly columns = input.required<readonly TableColumn[]>();
  readonly rows = input.required<readonly (readonly string[])[]>();
  /** What the table is about: its caption, and the name of the region that scrolls. */
  readonly label = input.required<string>();
}
