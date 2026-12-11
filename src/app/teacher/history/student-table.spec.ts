import { provideRouter } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import type { BlockStats, StudentProgress } from '../../data/stats-service';
import { StudentTable } from './student-table';
import { blockStats, exerciseStats } from './history-testing';

function text(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

/** Two blocks: «Tema 1» with exercises x1 and x2, «Tema 2» with x3. */
const BLOCKS: BlockStats[] = [
  blockStats('Tema 1', { exercises: [exerciseStats('Pares'), exerciseStats('Tabla')] }),
  blockStats('Tema 2', { assignments: 1, exercises: [exerciseStats('Suma')] }),
];

const PROGRESS: StudentProgress[] = [
  {
    student: { id: 's1', name: 'Ana López' },
    attempts: [
      { assignmentId: 'Pares', attemptId: 't1', status: 'submitted' },
      { assignmentId: 'Tabla', attemptId: 't2', status: 'passed' },
      { assignmentId: 'Suma', attemptId: 't3', status: 'tests_failed' },
    ],
  },
  { student: { id: 's2', name: 'Bruno Gil' }, attempts: [] },
];

describe('StudentTable', () => {
  async function setup(blocks = BLOCKS, progress = PROGRESS) {
    await render(StudentTable, { inputs: { blocks, progress }, providers: [provideRouter([])] });
    return screen.getByRole('table', {
      name: 'Ejercicios superados por cada alumno en cada bloque',
    });
  }

  /** The cells of the row of `name`. */
  function cells(name: string): HTMLElement[] {
    return within(
      screen.getByRole('rowheader', { name }).closest('tr') as HTMLElement,
    ).getAllByRole('cell');
  }

  it('leads from the name of each student to their page, in the same group', async () => {
    await render(StudentTable, {
      inputs: { blocks: BLOCKS, progress: PROGRESS, groupId: 'g1' },
      providers: [provideRouter([])],
    });

    expect(screen.getByRole('link', { name: 'Bruno Gil' }).getAttribute('href')).toBe(
      '/docente/alumnos/s2?grupo=g1',
    );
  });

  it('is a region named by its caption that takes the focus, as it scrolls sideways', async () => {
    await setup();

    const region = screen.getByRole('region', {
      name: 'Ejercicios superados por cada alumno en cada bloque',
    });
    expect(region.getAttribute('tabindex')).toBe('0');
  });

  it('has a row per student by name and a column per block', async () => {
    const table = await setup();

    expect(within(table).getAllByRole('columnheader').map(text)).toEqual([
      'Alumno',
      'Tema 1',
      'Tema 2',
    ]);
    expect(within(table).getAllByRole('rowheader').map(text)).toEqual(['Ana López', 'Bruno Gil']);
  });

  it('shows a block solved as a tick alone, and one pending with how many', async () => {
    await setup();

    const [first, second] = cells('Ana López');
    expect(within(first).getByRole('button').getAttribute('aria-label')).toBe(
      'Ana López, Tema 1: todo superado. Ver sus ejercicios',
    );
    expect(within(first).getByText('check_circle')).toBeTruthy();
    expect(text(second)).toBe('0 de 1');
    expect(within(second).getByRole('button').getAttribute('aria-label')).toBe(
      'Ana López, Tema 2: 0 de 1 superados. Ver sus ejercicios',
    );
  });

  it('says a block not started without a button', async () => {
    await setup();

    expect(cells('Bruno Gil').map(text)).toEqual(['–Sin empezar', '–Sin empezar']);
    expect(within(cells('Bruno Gil')[0]).queryByRole('button')).toBeNull();
  });

  it('opens the exercises of the block, each to the detail of its attempt', async () => {
    const partial: StudentProgress = {
      student: { id: 's1', name: 'Ana López' },
      attempts: [{ assignmentId: 'Tabla', attemptId: 't2', status: 'in_progress' }],
    };
    await setup(BLOCKS, [partial]);

    await userEvent.click(within(cells('Ana López')[0]).getByRole('button'));

    const menu = await screen.findByRole('menu');
    const items = within(menu).getAllByRole('menuitem');
    expect(items.map(text)).toEqual([
      expect.stringMatching(/^Pares .*Sin empezar$/),
      expect.stringMatching(/^Tabla .*En curso$/),
    ]);
    expect(items[0].getAttribute('aria-disabled')).toBe('true');
    expect(items[1].getAttribute('href')).toBe('/docente/historico/t2');
  });

  it('marks the language of a title without translation', async () => {
    const english = blockStats('b1', {
      exercises: [
        {
          ...exerciseStats('Loops'),
          exercise: { ...exerciseStats('Loops').exercise, sourceLocale: 'en' },
        },
      ],
    });
    await setup(
      [{ ...english, block: { ...english.block, title: 'Arrays', sourceLocale: 'en' } }],
      [
        {
          student: { id: 's1', name: 'Ana López' },
          attempts: [{ assignmentId: 'Loops', attemptId: 't1', status: 'in_progress' }],
        },
      ],
    );

    expect(screen.getByRole('columnheader', { name: 'Arrays' }).getAttribute('lang')).toBe('en');
    await userEvent.click(within(cells('Ana López')[0]).getByRole('button'));
    expect(
      within(await screen.findByRole('menu'))
        .getByText('Loops')
        .getAttribute('lang'),
    ).toBe('en');
  });

  it('explains what its cells mean', async () => {
    await setup();

    expect(screen.getByText('Todo superado')).toBeTruthy();
    expect(screen.getByText('«1 de 3»: ejercicios superados del bloque')).toBeTruthy();
    expect(screen.getByText('Pulsa una celda para ver sus ejercicios')).toBeTruthy();
  });
});
