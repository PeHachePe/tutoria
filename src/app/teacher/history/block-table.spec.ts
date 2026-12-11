import { provideRouter } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';

import type { BlockStats, DeadlineStats } from '../../data/stats-service';
import { BlockTable } from './block-table';
import { blockStats, deadlineStats, exerciseStats, someStudents } from './history-testing';

function text(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('BlockTable', () => {
  async function setup(blocks: BlockStats[], deadlines: DeadlineStats[] = [], students = 24) {
    await render(BlockTable, { inputs: { blocks, deadlines, students } });
    const table = screen.getByRole('table', { name: 'Cifras de cada bloque y de sus ejercicios' });
    /** The text of each cell of the row headed `name`. */
    const row = (name: string) =>
      within(screen.getByRole('rowheader', { name }).closest('tr') as HTMLElement)
        .getAllByRole('cell')
        .map(text);
    return { table, row };
  }

  it('says when each block was worked on and its figures', async () => {
    const { row } = await setup([
      blockStats('Tema 1', {
        firstAt: '2026-10-06T08:05:00.000Z',
        lastAt: '2026-10-20T09:00:00.000Z',
        attempts: 48,
        hints: 54,
        solved: 48,
        medianSeconds: 720,
        stuck: someStudents(6),
      }),
      blockStats('Tema 2', {
        firstAt: '2026-10-13T08:05:00.000Z',
        lastAt: '2026-10-13T09:30:00.000Z',
        activeStudents: 23,
        solved: 20,
        hints: 0,
        medianSeconds: null,
      }),
    ]);

    expect(row('Tema 1')).toEqual([
      '6 oct – 20 oct',
      '20 de 24',
      '100 %',
      '1,1',
      '12 min',
      '6 de 24',
    ]);
    expect(row('Tema 2')).toEqual(['13 oct', '23 de 24', '42 %', '0,0', '—', 'Nadie']);
  });

  it('names who got stuck in a block, each with a link to their page', async () => {
    await render(BlockTable, {
      inputs: {
        blocks: [blockStats('Tema 1', { stuck: someStudents(2) })],
        deadlines: [],
        students: 24,
        groupId: 'g1',
      },
      providers: [provideRouter([])],
    });

    expect(text(screen.getByText('Se atascaron en alguna prueba:').closest('p'))).toBe(
      'Se atascaron en alguna prueba: Alumno 1 y Alumno 2',
    );
    expect(screen.getByRole('link', { name: 'Alumno 2' }).getAttribute('href')).toBe(
      '/docente/alumnos/s2?grupo=g1',
    );
  });

  it('leaves the dates out of a block without them', async () => {
    const { row } = await setup([blockStats('Tema 1', { firstAt: null, lastAt: null })]);

    expect(row('Tema 1')[0]).toBe('');
  });

  it('lists the exercises of each block under it, with their figures', async () => {
    const { table, row } = await setup([
      blockStats('Tema 1', {
        exercises: [
          exerciseStats('Contar pares', {
            solved: 24,
            hints: 26,
            attempts: 24,
            stuck: someStudents(3),
          }),
          exerciseStats('Tabla', { activeStudents: 12, solved: 6, medianSeconds: null }),
        ],
      }),
    ]);

    expect(within(table).getAllByRole('rowheader').map(text)).toEqual([
      'Tema 1',
      'Contar pares',
      'Tabla',
    ]);
    expect(row('Contar pares')).toEqual(['', '20 de 24', '100 %', '1,1', '10 min', '3']);
    expect(row('Tabla')).toEqual(['', '12 de 24', '25 %', '0,5', '—', '']);
  });

  it('gives an exercise 0 % without students enrolled', async () => {
    const { row } = await setup(
      [blockStats('Tema 1', { exercises: [exerciseStats('Pares')] })],
      [],
      0,
    );

    expect(row('Pares')[2]).toBe('0 %');
  });

  it('marks the language of a title without translation', async () => {
    const stats = blockStats('b1', {
      exercises: [
        {
          ...exerciseStats('Loops'),
          exercise: { ...exerciseStats('Loops').exercise, sourceLocale: 'en' },
        },
      ],
    });
    await setup([{ ...stats, block: { ...stats.block, title: 'Arrays', sourceLocale: 'en' } }]);

    expect(screen.getByRole('rowheader', { name: 'Arrays' }).getAttribute('lang')).toBe('en');
    expect(screen.getByRole('rowheader', { name: 'Loops' }).getAttribute('lang')).toBe('en');
  });

  it('shows the due dates of each block under it, and only its own', async () => {
    const { table } = await setup(
      [blockStats('Tema 1'), blockStats('Tema 2')],
      [
        deadlineStats('Tema 2', '2026-11-06T22:59:00.000Z', {
          onTime: 40,
          missing: [{ student: { id: 's1', name: 'Ana López' }, pending: 2 }],
        }),
      ],
    );

    const [first, second] = within(table).getAllByRole('rowgroup').slice(1);
    expect(text(first)).not.toContain('Entrega');
    expect(text(second)).toContain('Entrega:');
    expect(text(second)).toContain('Falta 1: Ana López');
  });

  it('is a region that takes the focus, as it scrolls sideways', async () => {
    await setup([blockStats('Tema 1')]);

    // Named by its own caption, not by the heading of its section: two landmarks with the same name
    // fail axe's landmark-unique, and in the showcase that heading does not exist (7.4g1)
    const region = screen.getByRole('region', {
      name: 'Cifras de cada bloque y de sus ejercicios',
    });
    expect(region.getAttribute('tabindex')).toBe('0');
  });
});
