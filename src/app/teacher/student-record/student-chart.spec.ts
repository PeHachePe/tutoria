import { TestBed } from '@angular/core/testing';
import { screen, within } from '@testing-library/angular';

import type { StudentBlockRecord } from '../../data/stats-service';
import { StudentChart } from './student-chart';
import {
  recordAttempt,
  recordBlock,
  recordBlockOf,
  recordExercise,
} from '../../data/student-record-testing';

function setup(blocks: StudentBlockRecord[]): void {
  const fixture = TestBed.createComponent(StudentChart);
  fixture.componentRef.setInput('blocks', blocks);
  fixture.detectChanges();
  document.body.append(fixture.nativeElement);
}

function text(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function heights(): string[] {
  return screen.getAllByTestId('chart-bar').map((bar) => bar.style.height);
}

describe('StudentChart', () => {
  afterEach(() => document.body.replaceChildren());

  it('draws a bar per block started, with its hints per exercise and what was solved', () => {
    setup([
      recordBlockOf('Tema 1', [
        recordExercise('a', recordAttempt('a', { hints: 2 })),
        recordExercise('b', recordAttempt('b', { hints: 2, status: 'in_progress' })),
      ]),
      recordBlockOf('Tema 2', [recordExercise('c', recordAttempt('c', { hints: 1 }))], 2),
      recordBlockOf('Tema 3', [recordExercise('d', null)], 3),
    ]);

    const list = screen.getByRole('list', { name: 'Sus pistas por ejercicio, bloque a bloque' });
    expect(within(list).getAllByRole('listitem').map(text)).toEqual([
      'Tema 1: 2,0 pistas por ejercicio2,01 de 2 superados',
      'Tema 2: 1,0 pistas por ejercicio1,01 de 1 superados',
    ]);
    expect(heights()).toEqual(['100%', '50%']);
  });

  it('leaves the bars flat without hints, and marks a title in another language', () => {
    setup([
      {
        block: { ...recordBlock('b1'), title: 'Loops', sourceLocale: 'en' },
        exercises: [recordExercise('a', recordAttempt('a', { hints: 0 }))],
      },
    ]);

    expect(heights()).toEqual(['0%']);
    expect(screen.getByText('Loops').getAttribute('lang')).toBe('en');
  });
});
