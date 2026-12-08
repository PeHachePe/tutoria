import { computed, DestroyRef, inject, InjectionToken, resource, type Signal } from '@angular/core';

import type { AssignedGroup } from '../../data/exercise';
import { TutorService } from '../../data/tutor-service';

/**
 * The exam mode of the student (7.4i2, D-150): the groups whose teacher switched the tutor off, of
 * the whole area. While there is one, none of the student's tutors answers, in any exercise, nor the
 * mascot (D-137), and the area says so instead of an error.
 */
export interface ExamMode {
  /** The groups in exam mode; none until they load, or if they fail to. */
  readonly groups: Signal<readonly AssignedGroup[]>;
  /** Whether every tutor of the student is off. */
  readonly on: Signal<boolean>;
  /** Reads the groups again: the server said the tutor is off, before Realtime did. */
  check(): void;
}

/**
 * Only a flag of the area, not a store (§4.5), as `MASCOT_OPEN`: the area provides it with
 * `provideExamMode()`, and its two tutors (the general conversation and that of an exercise) and
 * its pages read it. A teacher's try of an exercise (4.3e) has none: no exam switches it off.
 */
export const EXAM_MODE = new InjectionToken<ExamMode>('EXAM_MODE');

export function provideExamMode() {
  return { provide: EXAM_MODE, useFactory: createExamMode };
}

function createExamMode(): ExamMode {
  const tutor = inject(TutorService);
  const groups = resource({ loader: () => tutor.examGroups() });
  // The teacher switches it in class: Realtime tells the area at once, without reloading the page
  const stop = tutor.watchExamGroups(() => groups.reload());
  inject(DestroyRef).onDestroy(stop);
  // A failed read keeps the tutors on: the server refuses them anyway, and then `check()` reads again
  const current = computed(() => (groups.hasValue() ? groups.value() : []));
  return {
    groups: current,
    on: computed(() => current().length > 0),
    check: () => groups.reload(),
  };
}
