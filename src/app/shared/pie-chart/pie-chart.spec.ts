import { render, screen } from '@testing-library/angular';

import type { Slice } from '../shown-data/data-view';
import { PieChart } from './pie-chart';

const SLICES: readonly Slice[] = [
  {
    id: 'passed',
    label: 'Sin fallos',
    value: 1,
    percent: '25 %',
    offset: 0,
    length: 25,
    stroke: 'stroke-success',
    swatch: 'bg-success',
  },
  {
    id: 'failed',
    label: 'Con fallos',
    value: 3,
    percent: '75 %',
    offset: 25,
    length: 75,
    stroke: 'stroke-warning',
    swatch: 'bg-warning',
  },
];

describe('PieChart', () => {
  async function setup(donut: boolean) {
    await render(PieChart, { inputs: { slices: SLICES, donut, label: 'Ejecuciones' } });
  }

  it('strokes each slice along its share, after the one before', async () => {
    await setup(false);
    const [first, second] = screen.getAllByTestId('chart-slice');
    expect(first.getAttribute('stroke-dasharray')).toBe('25 75');
    expect(first.getAttribute('stroke-dashoffset')).toBe('0');
    expect(first.getAttribute('r')).toBe('25');
    expect(second.getAttribute('stroke-dasharray')).toBe('75 25');
    expect(second.getAttribute('stroke-dashoffset')).toBe('-25');
    expect(second.getAttribute('class')).toBe('stroke-warning');
  });

  it('draws a ring, thinner and wider', async () => {
    await setup(true);
    const [first] = screen.getAllByTestId('chart-slice');
    expect(first.getAttribute('r')).toBe('40');
    expect(first.getAttribute('stroke-width')).toBe('16');
  });

  it('reads its legend: each part with its value and share', async () => {
    await setup(false);
    expect(screen.getByRole('list', { name: 'Ejecuciones' })).toBeTruthy();
    const items = screen.getAllByRole('listitem');
    expect(items.map((each) => each.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Sin fallos: 1, 25 %',
      'Con fallos: 3, 75 %',
    ]);
    expect(items[1].querySelector('.bg-warning')).toBeTruthy();
  });
});
