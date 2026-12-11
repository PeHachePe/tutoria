import { Component, computed, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { RouterLink } from '@angular/router';

import { APP_PATHS, TEACHER_PARAMS } from '../../core/app-paths';
import { LanguageService } from '../../core/i18n/language-service';
import type { AttemptStatus } from '../../data/attempt';
import { blockTitle, exerciseText } from '../../data/localized-text';
import type { BlockStats, StudentProgress } from '../../data/stats-service';
import { StatusChip } from '../../shared/status-chip/status-chip';

const SOLVED: ReadonlySet<AttemptStatus> = new Set(['passed', 'submitted']);

/** An exercise of a block as a student left it, with the way to its attempt. */
interface ExerciseEntry {
  readonly id: string;
  readonly title: string;
  readonly lang: string | null;
  readonly status: AttemptStatus;
  /** The detail of their attempt; null if they did not start it. */
  readonly path: string | null;
}

/**
 * «El alumnado, bloque a bloque» in the history (ficha 09, D-073): each student by name and, in each
 * started block, how many of its exercises they solved, to see who falls behind. A solved block is a
 * tick alone, so what is pending stands out; a started one opens the list of its exercises, each to
 * the detail of its attempt. Each name leads to the page of the student (7.4j). It describes, never
 * ranks (D-054): the order is the name, and each cell says a count, not a verdict.
 */
@Component({
  selector: 'app-student-table',
  imports: [
    MatButton,
    MatIcon,
    MatMenu,
    MatMenuContent,
    MatMenuItem,
    MatMenuTrigger,
    RouterLink,
    StatusChip,
  ],
  template: `
    <!-- Named by its caption: the heading names the section around it, and two regions with the
         same name are one too many (axe's landmark-unique). Focusable, as it scrolls sideways with many blocks and the keyboard has to reach it -->
    <div
      tabindex="0"
      role="region"
      aria-labelledby="history-students-caption"
      class="overflow-x-auto rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
    >
      <!-- As wide as its blocks: with one or two, a full width table leaves the counts far from the names -->
      <table class="border-collapse text-body-medium">
        <caption id="history-students-caption" class="sr-only" i18n="@@history.students.caption">
          Ejercicios superados por cada alumno en cada bloque
        </caption>
        <thead>
          <tr class="border-b border-outline-variant text-label-large text-on-surface-variant">
            <th
              scope="col"
              class="sticky start-0 bg-panel px-3 py-2 text-start"
              i18n="@@history.column.student"
            >
              Alumno
            </th>
            @for (column of columns(); track column.id) {
              <th
                scope="col"
                class="min-w-28 px-3 py-2 text-center align-bottom"
                [attr.lang]="column.lang"
              >
                {{ column.title }}
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id) {
            <tr class="border-b border-outline-variant last:border-b-0">
              <th
                scope="row"
                class="sticky start-0 whitespace-nowrap bg-panel px-3 py-1 text-start font-normal"
              >
                <a
                  class="text-primary underline-offset-2 hover:underline"
                  [routerLink]="row.path"
                  [queryParams]="pageQuery()"
                  >{{ row.name }}</a
                >
              </th>
              @for (cell of row.cells; track cell.blockId) {
                <td class="px-1 py-0.5 text-center">
                  @if (!cell.started) {
                    <span aria-hidden="true" class="text-on-surface-variant">–</span>
                    <span class="sr-only" i18n="@@history.student.notStarted">Sin empezar</span>
                  } @else {
                    <button
                      matButton
                      type="button"
                      class="min-w-0! px-2!"
                      [class]="cell.complete ? '' : 'text-on-surface!'"
                      [matMenuTriggerFor]="exercises"
                      [matMenuTriggerData]="{ entries: cell.entries }"
                      [attr.aria-label]="cell.label"
                    >
                      @if (cell.complete) {
                        <mat-icon class="m-0! size-5! text-[1.25rem]!" aria-hidden="true"
                          >check_circle</mat-icon
                        >
                      } @else {
                        <span i18n="@@history.of">{{ cell.solved }} de {{ cell.total }}</span>
                      }
                    </button>
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
    <ul
      class="flex flex-wrap items-center gap-x-4 gap-y-1 text-label-medium text-on-surface-variant"
    >
      <li class="flex items-center gap-1">
        <mat-icon class="size-4.5! text-[1.125rem]! text-primary" aria-hidden="true"
          >check_circle</mat-icon
        >
        <span i18n="@@history.students.legend.complete">Todo superado</span>
      </li>
      <li i18n="@@history.students.legend.partial">«1 de 3»: ejercicios superados del bloque</li>
      <li i18n="@@history.students.legend.none">–: sin empezar</li>
      <li i18n="@@history.students.legend.open">Pulsa una celda para ver sus ejercicios</li>
    </ul>

    <mat-menu #exercises="matMenu" class="history-exercises-menu">
      <ng-template matMenuContent let-entries="entries">
        @for (entry of entries; track entry.id) {
          @if (entry.path) {
            <a mat-menu-item [routerLink]="entry.path">
              <span class="flex w-full items-center justify-between gap-6">
                <span [attr.lang]="entry.lang">{{ entry.title }}</span>
                <app-status-chip [status]="entry.status" />
              </span>
            </a>
          } @else {
            <!-- Disabled but reachable, so a screen reader also hears it was not started -->
            <button mat-menu-item type="button" disabled disabledInteractive>
              <span class="flex w-full items-center justify-between gap-6">
                <span [attr.lang]="entry.lang">{{ entry.title }}</span>
                <app-status-chip [status]="entry.status" />
              </span>
            </button>
          }
        }
      </ng-template>
    </mat-menu>
  `,
  host: { class: 'flex flex-col gap-3' },
})
export class StudentTable {
  private readonly locale = inject(LanguageService).locale;

  /** The started blocks, in order: the columns. */
  readonly blocks = input.required<readonly BlockStats[]>();
  /** Each student by name: the rows. */
  readonly progress = input.required<readonly StudentProgress[]>();
  /** The group shown: the page of a student opens in it. */
  readonly groupId = input<string>();

  protected readonly pageQuery = computed(() => ({ [TEACHER_PARAMS.group]: this.groupId() }));

  protected readonly columns = computed(() =>
    this.blocks().map((stats) => {
      const { title, locale } = blockTitle(stats.block, this.locale);
      return { id: stats.block.id, title, lang: locale === this.locale ? null : locale };
    }),
  );

  protected readonly rows = computed(() => {
    const blocks = this.blocks();
    const columns = this.columns();
    return this.progress().map(({ student, attempts }) => {
      const byAssignment = new Map(attempts.map((attempt) => [attempt.assignmentId, attempt]));
      return {
        id: student.id,
        name: student.name,
        path: APP_PATHS.teacher.student(student.id),
        cells: blocks.map((stats, index) => {
          const entries: ExerciseEntry[] = stats.exercises.map((exercise) => {
            const attempt = byAssignment.get(exercise.assignmentId);
            const text = exerciseText(exercise.exercise, this.locale);
            return {
              id: exercise.assignmentId,
              title: text.title,
              lang: text.locale === this.locale ? null : text.locale,
              status: attempt?.status ?? 'not_started',
              path: attempt ? APP_PATHS.teacher.historyAttempt(attempt.attemptId) : null,
            };
          });
          const solved = entries.filter((entry) => SOLVED.has(entry.status)).length;
          const total = stats.assignments;
          const block = columns[index].title;
          return {
            blockId: stats.block.id,
            started: entries.some((entry) => entry.path !== null),
            solved,
            total,
            complete: solved === total,
            entries,
            label:
              solved === total
                ? $localize`:@@history.student.cell.complete:${student.name}:alumno:, ${block}:bloque:: todo superado. Ver sus ejercicios`
                : $localize`:@@history.student.cell:${student.name}:alumno:, ${block}:bloque:: ${solved}:superados: de ${total}:total: superados. Ver sus ejercicios`,
          };
        }),
      };
    });
  });
}
