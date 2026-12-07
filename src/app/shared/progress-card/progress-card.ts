import { Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

import type { ProgressLine } from '../shown-data/data-view';

/**
 * The progress of the student as the catalog counts it (7.4k4b, D-143, D-149): passed of assigned,
 * with a bar, and always what is ready to submit, highlighted, which the model does not always say;
 * then what is submitted and what is left to pass, and each subject. Every figure is text: the bars
 * are decorative.
 */
@Component({
  selector: 'app-progress-card',
  imports: [MatIcon],
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let all = total();
    <div class="flex flex-col gap-1">
      <p class="text-title-medium" i18n="@@progressCard.passed">
        {{ all.passed }} de {{ all.assigned }} superados
      </p>
      <span
        class="h-2 overflow-hidden rounded-full bg-surface-container-highest"
        aria-hidden="true"
      >
        <span
          class="block h-full rounded-full bg-primary forced-color-adjust-none"
          [style.width.%]="all.percent"
        ></span>
      </span>
    </div>
    <p
      class="flex items-center gap-2 rounded-lg px-3 py-2"
      [class]="
        all.readyToSubmit > 0
          ? 'bg-primary-container text-on-primary-container'
          : 'bg-surface-container text-on-surface-variant'
      "
    >
      <mat-icon class="shrink-0" aria-hidden="true">outbox</mat-icon>
      <span class="flex-1 text-label-large" i18n="@@progressCard.ready">Listos para entregar</span>
      <span class="sr-only">: </span>
      <span class="text-title-medium tabular-nums">{{ all.readyToSubmit }}</span>
    </p>
    <p class="text-body-small text-on-surface-variant" i18n="@@progressCard.rest">
      Entregados: {{ all.submitted }} · Por superar: {{ all.toPass }} (a medias:
      {{ all.inProgress }}, con fallos: {{ all.failing }}, sin empezar: {{ all.notStarted }})
    </p>
    @if (subjects().length > 1) {
      <ul
        class="flex flex-col gap-2"
        aria-label="Por asignatura"
        i18n-aria-label="@@progressCard.subjects"
      >
        @for (subject of subjects(); track $index) {
          <li class="flex flex-col gap-0.5">
            <span class="flex items-baseline gap-2 text-body-small">
              <!-- The separators only for a screen reader, which would read the texts together -->
              <span class="flex-1">{{ subject.name }}<span class="sr-only">: </span></span>
              <span class="tabular-nums" i18n="@@progressCard.subjectPassed"
                >{{ subject.passed }} de {{ subject.assigned }}</span
              >
              @if (subject.readyToSubmit > 0) {
                <span class="sr-only">, </span>
                <span class="text-primary" i18n="@@progressCard.subjectReady"
                  >· listos: {{ subject.readyToSubmit }}</span
                >
              }
            </span>
            <span
              class="h-1.5 overflow-hidden rounded-full bg-surface-container-highest"
              aria-hidden="true"
            >
              <span
                class="block h-full rounded-full bg-primary forced-color-adjust-none"
                [style.width.%]="subject.percent"
              ></span>
            </span>
          </li>
        }
      </ul>
    }
  `,
})
export class ProgressCard {
  readonly total = input.required<ProgressLine>();
  /** Each subject; with only one, the total already says it. */
  readonly subjects = input<readonly ProgressLine[]>([]);
}
