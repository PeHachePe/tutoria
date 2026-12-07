import { render, screen, within } from '@testing-library/angular';

import { DataTable } from './data-table';

describe('DataTable', () => {
  async function setup(rows: readonly (readonly string[])[]) {
    await render(DataTable, {
      inputs: {
        columns: [
          { label: 'Ejercicio', numeric: false },
          { label: 'Plazo', numeric: false },
          { label: 'Pistas', numeric: true },
        ],
        rows,
        label: 'Tus fechas de entrega',
      },
    });
  }

  it('reads as a table with its caption, inside a region the keyboard reaches', async () => {
    await setup([['Suma', 'Hoy', '2']]);
    const region = screen.getByRole('region', { name: 'Tus fechas de entrega' });
    expect(region.getAttribute('tabindex')).toBe('0');
    const table = within(region).getByRole('table', { name: 'Tus fechas de entrega' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((each) => each.textContent?.trim()),
    ).toEqual(['Ejercicio', 'Plazo', 'Pistas']);
  });

  it('heads each row with its first cell and aligns the figures to the end', async () => {
    await setup([['Suma', 'Hoy', '2']]);
    expect(screen.getByRole('rowheader').textContent?.trim()).toBe('Suma');
    const [text, figure] = screen.getAllByRole('cell');
    expect(text.classList).toContain('text-start');
    expect(figure.classList).toContain('text-end');
    expect(screen.getByRole('columnheader', { name: 'Pistas' }).classList).toContain('text-end');
  });

  it('says there is nothing to show without rows', async () => {
    await setup([]);
    const cell = screen.getByRole('cell');
    expect(cell.textContent?.trim()).toBe('No hay nada que enseñar.');
    expect(cell.getAttribute('colspan')).toBe('3');
  });
});
