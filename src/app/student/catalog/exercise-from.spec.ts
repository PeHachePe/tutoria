import { DefaultUrlSerializer } from '@angular/router';

import { APP_PATHS } from '../../core/app-paths';
import { exerciseFrom } from './exercise-from';

const serializer = new DefaultUrlSerializer();
const url = (path: string) => serializer.parse(path);

describe('exerciseFrom', () => {
  it('gives the assignment of the exercise the student comes from', () => {
    expect(exerciseFrom(url(APP_PATHS.student.exercise('assignment-1')))).toBe('assignment-1');
  });

  it('ignores the attempt in the query and the fragment', () => {
    expect(
      exerciseFrom(url(`${APP_PATHS.student.exercise('assignment-1')}?intento=2#codigo`)),
    ).toBe('assignment-1');
  });

  it.each([
    APP_PATHS.student.catalog,
    APP_PATHS.student.settings,
    `${APP_PATHS.student.catalog}/ejercicio`,
    `${APP_PATHS.student.exercise('assignment-1')}/more`,
    '/docente/ejercicio/assignment-1',
  ])('gives nothing coming from %s', (path) => {
    expect(exerciseFrom(url(path))).toBeNull();
  });

  it('gives nothing on the first page of the visit', () => {
    expect(exerciseFrom(undefined)).toBeNull();
  });
});
