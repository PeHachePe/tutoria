import type { ActivatedRouteSnapshot } from '@angular/router';

import { SEGMENTS } from '../../core/app-paths';

/** The name the one mascot carries for the browser, in `floating-tutor.html` and `animations.css`. */
export const MASCOT_TRANSITION_NAME = 'floating-mascot';

/** The type of the transitions where it glides, which `animations.css` animates. */
export const MASCOT_GLIDE = 'mascot-glide';

/** What the router passes on creating a view transition (its `ViewTransitionInfo`). */
export interface RouteTransition {
  readonly transition: ViewTransition;
  readonly from: ActivatedRouteSnapshot;
  readonly to: ActivatedRouteSnapshot;
}

/** Whether the route leads to the workspace of an exercise of the student: `/alumno/ejercicio/…`. */
function showsExercise(root: ActivatedRouteSnapshot): boolean {
  const segments: string[] = [];
  for (let route: ActivatedRouteSnapshot | null = root; route; route = route.firstChild) {
    segments.push(...route.url.map((segment) => segment.path));
  }
  return segments[0] === SEGMENTS.student.area && segments[1] === SEGMENTS.student.exercise;
}

/**
 * The router's view transitions (7.4k3, D-146): without animations, so each navigation changes as
 * before, except when the student enters an exercise or leaves it, where the browser glides the
 * mascot from where it was to where it is. A type marks them, instead of skipping the others,
 * because Angular logs each skipped transition as an error. A browser without types (older Firefox)
 * changes the page without the glide.
 */
export function mascotViewTransition({ transition, from, to }: RouteTransition): void {
  if (showsExercise(from) !== showsExercise(to) && 'types' in transition) {
    transition.types.add(MASCOT_GLIDE);
  }
}
