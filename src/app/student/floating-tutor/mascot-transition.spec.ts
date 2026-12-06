import type { ActivatedRouteSnapshot } from '@angular/router';

import { MASCOT_GLIDE, mascotViewTransition } from './mascot-transition';

describe('mascotViewTransition', () => {
  /** The snapshot of a URL as the router gives it: a route per segment, from the root down. */
  function routeAt(url: string): ActivatedRouteSnapshot {
    const root = url
      .split('/')
      .filter(Boolean)
      .reduceRight<unknown>((firstChild, path) => ({ url: [{ path }], firstChild }), null);
    return (root ?? { url: [], firstChild: null }) as ActivatedRouteSnapshot;
  }

  function typesOf(from: string, to: string): string[] {
    const types = new Set<string>();
    mascotViewTransition({
      transition: { types } as unknown as ViewTransition,
      from: routeAt(from),
      to: routeAt(to),
    });
    return [...types];
  }

  it('glides the mascot when the student enters an exercise, and when they leave it', () => {
    expect(typesOf('/alumno', '/alumno/ejercicio/exercise-3')).toEqual([MASCOT_GLIDE]);
    expect(typesOf('/alumno/ejercicio/exercise-3', '/alumno/ajustes')).toEqual([MASCOT_GLIDE]);
    expect(typesOf('/alumno/ejercicio/exercise-3', '/login')).toEqual([MASCOT_GLIDE]);
  });

  it('leaves any other navigation without animation', () => {
    expect(typesOf('/alumno', '/alumno/ajustes')).toEqual([]);
    expect(typesOf('/alumno/ejercicio/exercise-3', '/alumno/ejercicio/exercise-4')).toEqual([]);
    expect(typesOf('/', '/alumno')).toEqual([]);
    // The bank of the teacher starts like an exercise, but it is not one
    expect(typesOf('/docente/ejercicios', '/docente/en-vivo')).toEqual([]);
  });

  it('changes the page without the glide in a browser without types', () => {
    expect(() =>
      mascotViewTransition({
        transition: {} as ViewTransition,
        from: routeAt('/alumno'),
        to: routeAt('/alumno/ejercicio/exercise-3'),
      }),
    ).not.toThrow();
  });
});
