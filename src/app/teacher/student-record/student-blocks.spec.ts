import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { screen } from '@testing-library/angular';

import type { StudentGroupRecord } from '../../data/stats-service';
import { StudentBlocks } from './student-blocks';
import {
  recordAttempt,
  recordBlock,
  recordBlockOf,
  recordExercise,
  recordGroup,
} from '../../data/student-record-testing';

function setup(group: StudentGroupRecord): void {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(StudentBlocks);
  fixture.componentRef.setInput('group', group);
  fixture.componentRef.setInput('studentId', 'u-hugo');
  fixture.detectChanges();
  document.body.append(fixture.nativeElement);
}

function text(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function rows(): string[][] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.querySelectorAll('th, td')].map(text))
    .filter((cells) => cells.length);
}

describe('StudentBlocks', () => {
  afterEach(() => document.body.replaceChildren());

  it('names its scrollable zone by the caption of its table, not by the heading around it', () => {
    setup(recordGroup({ id: 'g1', blocks: [recordBlockOf('Tema 1', [])] }));

    const zone = screen.getByRole('region', {
      name: 'Ejercicios de cada bloque y lo que hizo en cada uno',
    });
    expect(zone.contains(screen.getByRole('table'))).toBe(true);
    // Two regions with the same name fail axe's landmark-unique
    expect(screen.queryByRole('region', { name: 'Bloque a bloque' })).toBeNull();
  });

  it('lists every block with its figures and, under it, each exercise as it was left', () => {
    setup(
      recordGroup({
        id: 'g1',
        blocks: [
          recordBlockOf('Tema 1', [
            recordExercise('Tabla', recordAttempt('a1', { hints: 2, hintLevel: 2, stuck: true }), {
              repetitions: 1,
            }),
            recordExercise(
              'Pares',
              recordAttempt('a2', {
                status: 'tests_failed',
                hints: 0,
                hintLevel: null,
                runs: 5,
                helpRequests: 1,
                startedAt: '2026-10-06T08:00:00.000Z',
                updatedAt: '2026-10-20T08:00:00.000Z',
                finishedAt: null,
              }),
              { repetitions: 3 },
            ),
          ]),
          recordBlockOf('Tema 2', [recordExercise('Suma', null)], 2),
        ],
      }),
    );

    expect(screen.getByRole('table', { name: /Ejercicios de cada bloque/ })).toBeTruthy();
    expect(rows()).toEqual([
      ['Tema 1', '1 de 2 superados', '2', '8', '', '6 oct – 20 oct'],
      [
        'TablareplaySe atascó en una prueba+1 práctica',
        'task_alt Entregado',
        '2 (nivel 2)',
        '3',
        '30 min',
        '6 oct',
      ],
      [
        'Paresfront_handLlamó al profesor+3 prácticas',
        'error Con fallos',
        '0',
        '5',
        '—',
        '6 oct – 20 oct',
      ],
      ['Tema 2', 'Sin empezar', '', '', '', ''],
      ['Suma', 'radio_button_unchecked Sin empezar', '', '', '', ''],
    ]);
    expect(screen.getByRole('link', { name: 'Tabla' }).getAttribute('href')).toBe(
      '/docente/alumnos/u-hugo/a1?grupo=g1',
    );
    expect(screen.queryByRole('link', { name: 'Suma' })).toBeNull();
  });

  it('marks the titles in another language', () => {
    setup(
      recordGroup({
        blocks: [
          {
            block: { ...recordBlock('b1'), title: 'Loops', sourceLocale: 'en' },
            exercises: [
              recordExercise('Sum', null, {
                exercise: {
                  title: 'Sum',
                  statement: '',
                  topics: [],
                  sourceLocale: 'en',
                  translations: {},
                },
              }),
            ],
          },
        ],
      }),
    );

    expect(screen.getByRole('rowheader', { name: 'Loops' }).getAttribute('lang')).toBe('en');
    expect(screen.getByText('Sum').getAttribute('lang')).toBe('en');
  });
});
