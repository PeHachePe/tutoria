import { Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

import { APP_PATHS, TEACHER_PARAMS } from '../../core/app-paths';
import { LanguageService } from '../../core/i18n/language-service';
import { exerciseText } from '../../data/localized-text';
import type { StudentAttemptRecord, StudentGroupRecord } from '../../data/stats-service';
import { MAX_HINT_LEVEL } from '../../data/tutor';
import { LinkList, type ListLink } from '../../shared/link-list/link-list';
import { FEW_RUNS, LARGE_PASTE_CHARS } from '../live/live-patterns';
import { type StudentPatternKind, studentPatterns } from './student-figures';

/** The icon of each fact, as the live panel and the detail draw them. */
const ICONS: Readonly<Record<StudentPatternKind, string>> = {
  stuck: 'replay',
  paste_submit: 'content_paste',
  top_hint: 'lightbulb',
  unhelpful: 'thumb_down',
  help: 'front_hand',
  practice: 'fitness_center',
};

/**
 * «Lo que destaca» of a student in a group (ficha 14): facts of how they work, each with its
 * exercises, which lead to the detail of their attempt. Said as facts and never as verdicts, in
 * the terms of the live panel (2.8, D-054): the teacher opens the attempt and judges.
 */
@Component({
  selector: 'app-student-patterns',
  imports: [MatIcon, LinkList],
  template: `
    @if (patterns().length) {
      <ul class="flex flex-col gap-3">
        @for (pattern of patterns(); track pattern.kind) {
          @let count = pattern.links.length;
          <li class="flex items-start gap-3">
            <mat-icon class="mt-0.5 shrink-0 text-on-surface-variant" aria-hidden="true">{{
              pattern.icon
            }}</mat-icon>
            <p class="text-body-large">
              @switch (pattern.kind) {
                @case ('stuck') {
                  <span i18n="@@student.pattern.stuck"
                    >Se atascó en una prueba en
                    {count, plural, =1 {1 ejercicio:} other {{{ count }} ejercicios:}}</span
                  >
                }
                @case ('paste_submit') {
                  <span i18n="@@student.pattern.pasteSubmit"
                    >Entregó con mucho texto traído de fuera ({{ largePaste }} caracteres o más) y
                    {{ fewRuns }} ejecuciones o menos en
                    {count, plural, =1 {1 ejercicio:} other {{{ count }} ejercicios:}}</span
                  >
                }
                @case ('top_hint') {
                  <span i18n="@@student.pattern.topHint"
                    >Pidió la pista de nivel {{ topLevel }}, la más cercana a la solución, en
                    {count, plural, =1 {1 ejercicio:} other {{{ count }} ejercicios:}}</span
                  >
                }
                @case ('unhelpful') {
                  <span i18n="@@student.pattern.unhelpful"
                    >Dijo que el tutor no le servía en
                    {count, plural, =1 {1 ejercicio:} other {{{ count }} ejercicios:}}</span
                  >
                }
                @case ('help') {
                  <span i18n="@@student.pattern.help"
                    >Llamó al profesor desde
                    {count, plural, =1 {1 ejercicio:} other {{{ count }} ejercicios:}}</span
                  >
                }
                @case ('practice') {
                  <span i18n="@@student.pattern.practice"
                    >Repitió para practicar
                    {count, plural,
                      =1 {1 ejercicio ya entregado:}
                      other {{{ count }} ejercicios ya entregados:}
                    }</span
                  >
                }
              }
              <!-- The space between the text and its exercises, which the template would drop -->
              &ngsp;<app-link-list [links]="pattern.links" />
            </p>
          </li>
        }
      </ul>
    } @else {
      <p class="text-body-large text-on-surface-variant" i18n="@@student.pattern.none">
        Nada que destacar: ni atascos, ni entregas con mucho texto traído de fuera, ni llamadas al
        profesor.
      </p>
    }
  `,
})
export class StudentPatterns {
  private readonly locale = inject(LanguageService).locale;

  readonly group = input.required<StudentGroupRecord>();
  readonly studentId = input.required<string>();

  protected readonly largePaste = LARGE_PASTE_CHARS;
  protected readonly fewRuns = FEW_RUNS;
  protected readonly topLevel = MAX_HINT_LEVEL;

  protected readonly patterns = computed(() => {
    const studentId = this.studentId();
    const query = { [TEACHER_PARAMS.group]: this.group().id };
    return studentPatterns(this.group()).map(({ kind, exercises }) => ({
      kind,
      icon: ICONS[kind],
      links: exercises.map(({ assignmentId, exercise, attempt }): ListLink => {
        const text = exerciseText(exercise, this.locale);
        return {
          id: assignmentId,
          label: text.title,
          lang: text.locale === this.locale ? null : text.locale,
          // Every exercise of a fact was started: the facts are of its attempt
          path: APP_PATHS.teacher.studentAttempt(studentId, (attempt as StudentAttemptRecord).id),
          queryParams: query,
        };
      }),
    }));
  });
}
