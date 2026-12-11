import { formatDate } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';

import { APP_PATHS, TEACHER_PARAMS } from '../../core/app-paths';
import { LanguageService } from '../../core/i18n/language-service';
import { blockTitle, exerciseText } from '../../data/localized-text';
import type { BlockStats, DeadlineStats, WorkStats } from '../../data/stats-service';
import { formatDuration } from '../../shared/format-duration';
import { LinkList, type ListLink } from '../../shared/link-list/link-list';
import { BlockDeadlines } from './block-deadlines';
import { averageHints, formatAverage, formatPercent, solvedPercent } from './history-figures';

const SECOND_MS = 1000;
const DAY_FORMAT = 'd MMM';
const PERCENT = 100;
/** The columns of the table, for the rows that span all of them. */
const COLUMN_COUNT = 7;

/**
 * «Bloque a bloque» in the history (ficha 09, D-073): every started block in order, when it was
 * worked on and its figures, with a row per exercise under it, who got stuck, by name and each to
 * their page (7.4j), and its due dates (D-054). All of it in sight: what to go over is an exercise,
 * and comparing blocks needs no clicks.
 */
@Component({
  selector: 'app-block-table',
  imports: [BlockDeadlines, LinkList],
  template: `
    <!-- Named by its caption: the heading names the section around it, and two regions with the
         same name are one too many (axe's landmark-unique). Focusable, as it scrolls sideways on a phone and the keyboard has to reach it -->
    <div
      tabindex="0"
      role="region"
      aria-labelledby="history-blocks-caption"
      class="overflow-x-auto rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
    >
      <table class="w-full border-collapse text-start text-body-medium">
        <caption id="history-blocks-caption" class="sr-only" i18n="@@history.blocks.caption">
          Cifras de cada bloque y de sus ejercicios
        </caption>
        <thead>
          <tr class="border-b border-outline-variant text-label-large text-on-surface-variant">
            <th
              scope="col"
              class="sticky start-0 bg-panel px-3 py-2 text-start"
              i18n="@@history.column.block"
            >
              Bloque y ejercicios
            </th>
            <th scope="col" class="px-3 py-2 text-start" i18n="@@history.column.when">Cuándo</th>
            <th scope="col" class="px-3 py-2 text-end" i18n="@@history.column.worked">
              Lo trabajaron
            </th>
            <th scope="col" class="px-3 py-2 text-end" i18n="@@history.column.solved">Superado</th>
            <th scope="col" class="px-3 py-2 text-end" i18n="@@history.column.hintsPerExercise">
              Pistas por ejercicio
            </th>
            <th scope="col" class="px-3 py-2 text-end" i18n="@@history.column.time">Tiempo</th>
            <th scope="col" class="px-3 py-2 text-end" i18n="@@history.column.stuck">
              Se atascaron
            </th>
          </tr>
        </thead>
        @for (row of rows(); track row.id) {
          <tbody class="border-b border-outline-variant last:border-b-0">
            <tr>
              <th
                scope="row"
                class="sticky start-0 min-w-44 bg-panel px-3 pt-3 pb-1 text-start text-title-small sm:min-w-56"
                [attr.lang]="row.lang"
              >
                {{ row.title }}
              </th>
              <td class="whitespace-nowrap px-3 pt-3 pb-1">
                {{ row.when }}
              </td>
              <td class="whitespace-nowrap px-3 pt-3 pb-1 text-end" i18n="@@history.of">
                {{ row.worked }} de {{ students() }}
              </td>
              <td class="px-3 pt-3 pb-1 text-end font-medium">{{ row.solved }}</td>
              <td class="px-3 pt-3 pb-1 text-end font-medium">{{ row.hints }}</td>
              <td class="whitespace-nowrap px-3 pt-3 pb-1 text-end font-medium">{{ row.time }}</td>
              <td class="whitespace-nowrap px-3 pt-3 pb-1 text-end font-medium">
                @if (row.stuck) {
                  <ng-container i18n="@@history.of"
                    >{{ row.stuck }} de {{ students() }}</ng-container
                  >
                } @else {
                  <ng-container i18n="@@history.figure.stuck.none">Nadie</ng-container>
                }
              </td>
            </tr>
            @for (exercise of row.exercises; track exercise.id) {
              <tr class="text-on-surface-variant">
                <th
                  scope="row"
                  class="sticky start-0 bg-panel py-1 ps-7 pe-3 text-start font-normal"
                  [attr.lang]="exercise.lang"
                >
                  {{ exercise.title }}
                </th>
                <td></td>
                <td class="whitespace-nowrap px-3 py-1 text-end" i18n="@@history.of">
                  {{ exercise.worked }} de {{ students() }}
                </td>
                <td class="px-3 py-1 text-end">{{ exercise.solved }}</td>
                <td class="px-3 py-1 text-end">{{ exercise.hints }}</td>
                <td class="whitespace-nowrap px-3 py-1 text-end">{{ exercise.time }}</td>
                <td class="px-3 py-1 text-end">
                  @if (exercise.stuck) {
                    {{ exercise.stuck }}
                  }
                </td>
              </tr>
            }
            @if (row.stuckLinks.length) {
              <tr>
                <td
                  class="px-3 pt-2 text-body-medium text-on-surface-variant"
                  [attr.colspan]="columnCount"
                >
                  <p ngPreserveWhitespaces>
                    <span class="font-medium text-on-surface" i18n="@@history.stuck.names"
                      >Se atascaron en alguna prueba:</span
                    >
                    <app-link-list [links]="row.stuckLinks" />
                  </p>
                </td>
              </tr>
            }
            @if (row.deadlines.length) {
              <tr>
                <td class="px-3 pb-2" [attr.colspan]="columnCount">
                  <app-block-deadlines [deadlines]="row.deadlines" [students]="students()" />
                </td>
              </tr>
            } @else {
              <tr aria-hidden="true">
                <td class="pb-2" [attr.colspan]="columnCount"></td>
              </tr>
            }
          </tbody>
        }
      </table>
    </div>
  `,
})
export class BlockTable {
  private readonly locale = inject(LanguageService).locale;

  /** The started blocks, in order. */
  readonly blocks = input.required<readonly BlockStats[]>();
  /** Every due date of the group, by date. */
  readonly deadlines = input<readonly DeadlineStats[]>([]);
  /** Students enrolled now. */
  readonly students = input.required<number>();
  /** The group shown: the page of a student who got stuck opens in it. */
  readonly groupId = input<string>();

  protected readonly columnCount = COLUMN_COUNT;

  protected readonly rows = computed(() => {
    const students = this.students();
    return this.blocks().map((stats) => {
      const { title, locale } = blockTitle(stats.block, this.locale);
      return {
        id: stats.block.id,
        title,
        lang: locale === this.locale ? null : locale,
        when: this.when(stats),
        worked: stats.activeStudents,
        solved: formatPercent(solvedPercent(stats, students), this.locale),
        hints: formatAverage(averageHints(stats), this.locale),
        time: this.time(stats),
        stuck: stats.stuck.length,
        stuckLinks: stats.stuck.map(({ id, name }): ListLink => ({
          id,
          label: name,
          path: APP_PATHS.teacher.student(id),
          queryParams: { [TEACHER_PARAMS.group]: this.groupId() },
        })),
        deadlines: this.deadlines().filter((deadline) => deadline.blockId === stats.block.id),
        exercises: stats.exercises.map((exercise) => {
          const text = exerciseText(exercise.exercise, this.locale);
          return {
            id: exercise.assignmentId,
            title: text.title,
            lang: text.locale === this.locale ? null : text.locale,
            worked: exercise.activeStudents,
            solved: formatPercent(
              students ? Math.round((exercise.solved / students) * PERCENT) : 0,
              this.locale,
            ),
            hints: formatAverage(averageHints(exercise), this.locale),
            time: this.time(exercise),
            stuck: exercise.stuck.length,
          };
        }),
      };
    });
  });

  /** «6 oct» or «6 oct – 20 oct»: from the first attempt to the last change, by day. */
  private when({ firstAt, lastAt }: BlockStats): string {
    if (!firstAt || !lastAt) return '';
    const first = formatDate(firstAt, DAY_FORMAT, this.locale);
    const last = formatDate(lastAt, DAY_FORMAT, this.locale);
    return first === last ? first : `${first} – ${last}`;
  }

  /** The median, or a dash without submissions. */
  private time(stats: WorkStats): string {
    return stats.medianSeconds === null ? '—' : formatDuration(stats.medianSeconds * SECOND_MS);
  }
}
