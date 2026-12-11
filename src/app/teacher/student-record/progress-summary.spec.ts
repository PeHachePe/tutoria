import { TestBed } from '@angular/core/testing';
import { screen } from '@testing-library/angular';

import type { StudentGroupRecord } from '../../data/stats-service';
import { ProgressSummary } from './progress-summary';
import {
  recordAttempt,
  recordBlockOf,
  recordExercise,
  recordGroup,
} from '../../data/student-record-testing';

function setup(group: StudentGroupRecord): ProgressSummary {
  const fixture = TestBed.createComponent(ProgressSummary);
  fixture.componentRef.setInput('group', group);
  fixture.detectChanges();
  document.body.append(fixture.nativeElement);
  return fixture.componentInstance;
}

function text(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('ProgressSummary', () => {
  afterEach(() => document.body.replaceChildren());

  it('says how many exercises were solved and submitted, and each status in the drawn order', () => {
    setup(
      recordGroup({
        blocks: [
          recordBlockOf('Tema 1', [
            recordExercise('Tabla'),
            recordExercise('Pares', recordAttempt('a2', { status: 'tests_failed' })),
            recordExercise('Suma', null),
          ]),
        ],
      }),
    );

    expect(text(screen.getByText(/ejercicios superados/))).toBe('1 de 3 ejercicios superados');
    expect(screen.getByText('1 entregado')).toBeTruthy();
    expect(screen.getAllByRole('listitem').map(text)).toEqual([
      'Con fallos: 1',
      'Entregado: 1',
      'Sin empezar: 1',
    ]);
  });

  it('counts several submitted, and names up to three exercises per segment', () => {
    const titles = ['A', 'B', 'C', 'D', 'E'];
    const summary = setup(
      recordGroup({
        blocks: [
          recordBlockOf(
            'Tema 1',
            titles.map((title) => recordExercise(title)),
          ),
        ],
      }),
    );

    expect(screen.getByText('5 entregados')).toBeTruthy();
    // The names are the tooltips of the bar, a drawing: read from what it draws
    expect(summary['segments']().find(({ status }) => status === 'submitted')?.names).toBe(
      'A, B, C y 2 más',
    );
  });
});
