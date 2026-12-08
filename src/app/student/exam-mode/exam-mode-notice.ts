import { Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

import { LanguageService } from '../../core/i18n/language-service';
import type { AssignedGroup } from '../../data/exercise';
import { subjectName } from '../../data/localized-text';

/**
 * What the student sees instead of the tutor during an exam (7.4i2, D-150): that it is off, who
 * switched it off and what still works. A status, announced once when it appears, never an error.
 */
@Component({
  selector: 'app-exam-mode-notice',
  imports: [MatIcon],
  host: { class: 'block' },
  template: `<div
    class="flex items-start gap-3 rounded-xl bg-tertiary-container px-4 py-3 text-on-tertiary-container"
    role="status"
  >
    <mat-icon class="mt-0.5 shrink-0" aria-hidden="true">quiz</mat-icon>
    <p class="text-body-medium">
      <strong class="text-title-small" i18n="@@examMode.title">Modo examen: tutor apagado.</strong>
      {{ reason() }}
      <ng-container i18n="@@examMode.stillWorks"
        >Hasta que lo desactive, ni la mascota ni el tutor de los ejercicios responden; puedes
        seguir trabajando y entregar.</ng-container
      >
    </p>
  </div>`,
})
export class ExamModeNotice {
  private readonly locale = inject(LanguageService).locale;

  /** The groups in exam mode: at least one. */
  readonly groups = input.required<readonly AssignedGroup[]>();

  /** Who switched it off, by the subjects of their groups, once each. */
  protected readonly reason = computed(() => {
    const subjects = [
      ...new Set(this.groups().map(({ subject }) => subjectName(subject, this.locale).name)),
    ];
    const list = new Intl.ListFormat(this.locale, { type: 'conjunction' }).format(subjects);
    return subjects.length === 1
      ? $localize`:@@examMode.byTeacher:Lo ha activado tu docente de ${list}:subject:.`
      : $localize`:@@examMode.byTeachers:Lo han activado tus docentes de ${list}:subjects:.`;
  });
}
