import { render, screen, within } from '@testing-library/angular';

import type { BlockStats } from '../../data/stats-service';
import { HintChart } from './hint-chart';
import { blockStats } from './history-testing';

describe('HintChart', () => {
  async function setup(blocks: BlockStats[]) {
    await render(HintChart, { inputs: { blocks, students: 24 } });
    const list = screen.getByRole('list', { name: 'Pistas por ejercicio, bloque a bloque' });
    return {
      list,
      items: within(list).getAllByRole('listitem'),
      bars: within(list).getAllByTestId('chart-bar'),
    };
  }

  it('draws a bar per block of a falling series, with its value and height', async () => {
    const { items, bars } = await setup([
      blockStats('Tema 1', { hints: 44, attempts: 40 }),
      blockStats('Tema 2', { hints: 22, attempts: 40 }),
      blockStats('Tema 3', { hints: 11, attempts: 40 }),
    ]);

    // What a screen reader reads: the title and its value; the drawn value is hidden
    expect(
      items.map((item) =>
        item.querySelector('[lang], span')?.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual([
      'Tema 1: 1,1 pistas por ejercicio',
      'Tema 2: 0,6 pistas por ejercicio',
      'Tema 3: 0,3 pistas por ejercicio',
    ]);
    expect(bars.map((bar) => bar.textContent?.trim())).toEqual(['1,1', '0,6', '0,3']);
    expect(bars.map((bar) => bar.style.height)).toEqual(['100%', '50%', '25%']);
    expect(bars[0].closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('is not a set of links: the table of the page has the figures of each block', async () => {
    const { list } = await setup([blockStats('Tema 1'), blockStats('Tema 2')]);

    expect(within(list).queryAllByRole('link')).toEqual([]);
  });

  it('gives a block without hints its minimum height', async () => {
    const { bars } = await setup([blockStats('Tema 1', { hints: 0 })]);

    expect(bars[0].style.height).toBe('0%');
    expect(bars[0].classList).toContain('min-h-0.5');
  });

  it('explains its colours', async () => {
    await setup([blockStats('Tema 1')]);

    expect(screen.getByText('Cuenta para la tendencia')).toBeTruthy();
    expect(screen.queryByText('Menos de media clase: no cuenta')).toBeNull();
  });

  it('greys out a block few students worked on and says how many', async () => {
    const { list, bars } = await setup([
      blockStats('Tema 1'),
      blockStats('Recuperación', { activeStudents: 1, attempts: 1, hints: 1 }),
      blockStats('Repaso', { activeStudents: 3, attempts: 3, hints: 0 }),
    ]);

    expect(bars.map((bar) => bar.classList.contains('bg-outline-variant'))).toEqual([
      false,
      true,
      true,
    ]);
    expect(bars[0].classList).toContain('bg-primary');
    expect(within(list).getByText('1 alumno')).toBeTruthy();
    expect(screen.getByText('Menos de media clase: no cuenta')).toBeTruthy();
    expect(within(list).getByText('3 alumnos')).toBeTruthy();
  });

  it('marks the language of a title without translation', async () => {
    const english = blockStats('b1');
    const { items } = await setup([
      { ...english, block: { ...english.block, title: 'Loops', sourceLocale: 'en' } },
    ]);

    expect(
      within(items[0])
        .getByText(/^Loops/)
        .getAttribute('lang'),
    ).toBe('en');
  });
});
