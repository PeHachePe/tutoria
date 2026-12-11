import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { screen } from '@testing-library/angular';

import type { StudentGroupRecord } from '../../data/stats-service';
import { StudentPatterns } from './student-patterns';
import {
  recordAttempt,
  recordBlockOf,
  recordExercise,
  recordGroup,
} from '../../data/student-record-testing';

function setup(group: StudentGroupRecord): void {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(StudentPatterns);
  fixture.componentRef.setInput('group', group);
  fixture.componentRef.setInput('studentId', 'u-hugo');
  fixture.detectChanges();
  document.body.append(fixture.nativeElement);
}

function text(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function groupOf(...exercises: ReturnType<typeof recordExercise>[]): StudentGroupRecord {
  return recordGroup({ id: 'g1', blocks: [recordBlockOf('Tema 1', exercises)] });
}

describe('StudentPatterns', () => {
  afterEach(() => document.body.replaceChildren());

  it('says each fact once, with one exercise, each to the detail of its attempt', () => {
    setup(
      groupOf(
        recordExercise(
          'Tabla',
          recordAttempt('a1', {
            stuck: true,
            pastedChars: 400,
            runs: 1,
            hintLevel: 3,
            unhelpful: 2,
            helpRequests: 1,
          }),
          { repetitions: 1 },
        ),
      ),
    );

    expect(screen.getAllByRole('listitem').map(text)).toEqual([
      'replaySe atascó en una prueba en 1 ejercicio: Tabla',
      'content_pasteEntregó con mucho texto traído de fuera (100 caracteres o más) y 2 ejecuciones o menos en 1 ejercicio: Tabla',
      'lightbulbPidió la pista de nivel 3, la más cercana a la solución, en 1 ejercicio: Tabla',
      'thumb_downDijo que el tutor no le servía en 1 ejercicio: Tabla',
      'front_handLlamó al profesor desde 1 ejercicio: Tabla',
      'fitness_centerRepitió para practicar 1 ejercicio ya entregado: Tabla',
    ]);
    expect(
      screen.getAllByRole('link', { name: 'Tabla' }).map((link) => link.getAttribute('href')),
    ).toEqual(Array(6).fill('/docente/alumnos/u-hugo/a1?grupo=g1'));
  });

  it('counts several exercises, and marks a title in another language', () => {
    const facts = {
      stuck: true,
      pastedChars: 400,
      runs: 1,
      hintLevel: 3,
      unhelpful: 1,
      helpRequests: 1,
    } as const;
    setup(
      groupOf(
        recordExercise('Tabla', recordAttempt('a1', facts), { repetitions: 1 }),
        recordExercise('Sum', recordAttempt('a2', facts), {
          repetitions: 2,
          exercise: {
            title: 'Sum',
            statement: '',
            topics: [],
            sourceLocale: 'en',
            translations: {},
          },
        }),
      ),
    );

    expect(screen.getAllByRole('listitem').map(text)).toEqual([
      'replaySe atascó en una prueba en 2 ejercicios: Tabla y Sum',
      'content_pasteEntregó con mucho texto traído de fuera (100 caracteres o más) y 2 ejecuciones o menos en 2 ejercicios: Tabla y Sum',
      'lightbulbPidió la pista de nivel 3, la más cercana a la solución, en 2 ejercicios: Tabla y Sum',
      'thumb_downDijo que el tutor no le servía en 2 ejercicios: Tabla y Sum',
      'front_handLlamó al profesor desde 2 ejercicios: Tabla y Sum',
      'fitness_centerRepitió para practicar 2 ejercicios ya entregados: Tabla y Sum',
    ]);
    expect(screen.getAllByRole('link', { name: 'Sum' })[0].getAttribute('lang')).toBe('en');
  });

  it('says when there is nothing to point out', () => {
    setup(groupOf(recordExercise('Tabla'), recordExercise('Pares', null)));

    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.getByText(/^Nada que destacar/)).toBeTruthy();
  });
});
