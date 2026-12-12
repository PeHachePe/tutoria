import { formatDate } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';

import { APP_PATHS, TEACHER_PARAMS } from '../../core/app-paths';
import { LanguageService } from '../../core/i18n/language-service';
import type { AttemptStatus } from '../../data/attempt';
import { blockTitle, exerciseText } from '../../data/localized-text';
import type { StudentAttemptRecord, StudentGroupRecord } from '../../data/stats-service';
import { formatDuration } from '../../shared/format-duration';
import { StatusChip } from '../../shared/status-chip/status-chip';
import { blockFigures } from './student-figures';

const DAY_FORMAT = 'd MMM';

/**
 * «Bloque a bloque» of a student (ficha 14): every block of the group with exercises for them, in
 * order, with what they did in it and, under it, each exercise as they left it, with its figures
 * and the way to the detail of its attempt, which comes back here. All of it in sight, as the
 * history (D-073).
 */
@Component({
  selector: 'app-student-blocks',
  imports: [MatIcon, MatTooltip, RouterLink, StatusChip],
  template: `
    <!-- Named by its caption: the heading names the section around it, and two regions with the
         same name are one too many (axe's landmark-unique). Focusable, as it scrolls sideways on a
         phone and the keyboard has to reach it -->
    <div
      tabindex="0"
      role="region"
      aria-labelledby="student-blocks-caption"
      class="overflow-x-auto rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
    >
      <table class="w-full border-collapse text-start text-body-medium">
        <caption id="student-blocks-caption" class="sr-only" i18n="@@student.blocks.caption">
          Ejercicios de cada bloque y lo que hizo en cada uno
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
            <th scope="col" class="px-3 py-2 text-start" i18n="@@student.column.status">Estado</th>
            <th scope="col" class="px-3 py-2 text-end" i18n="@@student.column.hints">Pistas</th>
            <th scope="col" class="px-3 py-2 text-end" i18n="@@student.column.runs">Ejecuciones</th>
            <th scope="col" class="px-3 py-2 text-end" i18n="@@history.column.time">Tiempo</th>
            <th scope="col" class="px-3 py-2 text-start" i18n="@@student.column.when">Cuándo</th>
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
              <td class="whitespace-nowrap px-3 pt-3 pb-1 font-medium">
                @if (row.started) {
                  <ng-container i18n="@@student.block.solved"
                    >{{ row.solved }} de {{ row.exercises }} superados</ng-container
                  >
                } @else {
                  <ng-container i18n="@@status.notStarted">Sin empezar</ng-container>
                }
              </td>
              <td class="px-3 pt-3 pb-1 text-end font-medium">
                {{ row.started ? row.hints : '' }}
              </td>
              <td class="px-3 pt-3 pb-1 text-end font-medium">{{ row.started ? row.runs : '' }}</td>
              <td class="px-3 pt-3 pb-1"></td>
              <td class="whitespace-nowrap px-3 pt-3 pb-1">{{ row.when }}</td>
            </tr>
            @for (exercise of row.entries; track exercise.id) {
              <tr class="text-on-surface-variant">
                <th
                  scope="row"
                  class="sticky start-0 bg-panel py-1 ps-7 pe-3 text-start font-normal"
                >
                  <span class="flex flex-wrap items-center gap-x-1.5">
                    @if (exercise.path) {
                      <a
                        class="text-primary underline-offset-2 hover:underline"
                        [routerLink]="exercise.path"
                        [queryParams]="query()"
                        queryParamsHandling="merge"
                        [attr.lang]="exercise.lang"
                        >{{ exercise.title }}</a
                      >
                    } @else {
                      <span [attr.lang]="exercise.lang">{{ exercise.title }}</span>
                    }
                    @if (exercise.stuck) {
                      <mat-icon
                        class="size-4.5! text-[1.125rem]! text-on-surface-variant"
                        aria-hidden="true"
                        [matTooltip]="stuckLabel"
                        >replay</mat-icon
                      >
                      <span class="sr-only">{{ stuckLabel }}</span>
                    }
                    @if (exercise.called) {
                      <mat-icon
                        class="size-4.5! text-[1.125rem]! text-on-surface-variant"
                        aria-hidden="true"
                        [matTooltip]="calledLabel"
                        >front_hand</mat-icon
                      >
                      <span class="sr-only">{{ calledLabel }}</span>
                    }
                    @if (exercise.repetitions) {
                      <span
                        class="text-label-medium"
                        i18n="@@student.exercise.practice"
                        >{exercise.repetitions, plural,
                          =1 {+1 práctica}
                          other {+{{ exercise.repetitions }} prácticas}
                        }</span
                      >
                    }
                  </span>
                </th>
                <td class="px-3 py-1">
                  <app-status-chip [status]="exercise.status" />
                </td>
                <td class="whitespace-nowrap px-3 py-1 text-end">
                  @if (exercise.attempt; as attempt) {
                    {{ attempt.hints }}
                    @if (attempt.hintLevel) {
                      <span i18n="@@live.hintLevel">(nivel {{ attempt.hintLevel }})</span>
                    }
                  }
                </td>
                <td class="px-3 py-1 text-end">{{ exercise.attempt?.runs }}</td>
                <td class="whitespace-nowrap px-3 py-1 text-end">{{ exercise.time }}</td>
                <td class="whitespace-nowrap px-3 py-1">{{ exercise.when }}</td>
              </tr>
            }
            <tr aria-hidden="true">
              <td class="pb-2" colspan="6"></td>
            </tr>
          </tbody>
        }
      </table>
    </div>
  `,
})
export class StudentBlocks {
  private readonly locale = inject(LanguageService).locale;

  readonly group = input.required<StudentGroupRecord>();
  readonly studentId = input.required<string>();

  protected readonly stuckLabel = $localize`:@@student.exercise.stuck:Se atascó en una prueba`;
  protected readonly calledLabel = $localize`:@@student.exercise.called:Llamó al profesor`;

  /** The detail of an attempt comes back to the page in this same group. */
  protected readonly query = computed(() => ({ [TEACHER_PARAMS.group]: this.group().id }));

  protected readonly rows = computed(() => {
    const studentId = this.studentId();
    return this.group().blocks.map((record) => {
      const { title, locale } = blockTitle(record.block, this.locale);
      const figures = blockFigures(record);
      return {
        id: record.block.id,
        title,
        lang: locale === this.locale ? null : locale,
        started: figures.started > 0,
        exercises: figures.exercises,
        solved: figures.solved,
        hints: figures.hints,
        runs: figures.runs,
        when: this.range(figures.firstAt, figures.lastAt),
        entries: record.exercises.map(({ assignmentId, exercise, attempt, repetitions }) => {
          const text = exerciseText(exercise, this.locale);
          return {
            id: assignmentId,
            title: text.title,
            lang: text.locale === this.locale ? null : text.locale,
            attempt,
            status: (attempt?.status ?? 'not_started') as AttemptStatus,
            path: attempt ? APP_PATHS.teacher.studentAttempt(studentId, attempt.id) : null,
            stuck: attempt?.stuck === true,
            called: (attempt?.helpRequests ?? 0) > 0,
            repetitions,
            time: attempt ? this.time(attempt) : '',
            when: attempt ? this.range(attempt.startedAt, attempt.updatedAt) : '',
          };
        }),
      };
    });
  });

  /** «6 oct» or «6 oct – 20 oct», by day; empty without dates. */
  private range(first: string | null, last: string | null): string {
    if (!first || !last) return '';
    const from = formatDate(first, DAY_FORMAT, this.locale);
    const to = formatDate(last, DAY_FORMAT, this.locale);
    return from === to ? from : `${from} – ${to}`;
  }

  /** From opening to submitting, or a dash until it is submitted. */
  private time({ status, startedAt, finishedAt }: StudentAttemptRecord): string {
    // The server always sets when it was submitted (2.4)
    return status === 'submitted'
      ? formatDuration(Date.parse(finishedAt as string) - Date.parse(startedAt))
      : '—';
  }
}
