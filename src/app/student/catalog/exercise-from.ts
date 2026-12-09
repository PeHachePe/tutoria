import { PRIMARY_OUTLET, type UrlTree } from '@angular/router';

import { SEGMENTS } from '../../core/app-paths';

/**
 * The assignment of the exercise a URL opens (`/alumno/ejercicio/:id`), or null for any other page:
 * where the student comes from when the catalog opens, to take them back to it (7.4n4).
 */
export function exerciseFrom(url: UrlTree | undefined): string | null {
  const segments = url?.root.children[PRIMARY_OUTLET]?.segments.map(({ path }) => path) ?? [];
  const [area, page, assignmentId] = segments;
  return segments.length === 3 &&
    area === SEGMENTS.student.area &&
    page === SEGMENTS.student.exercise
    ? assignmentId
    : null;
}
