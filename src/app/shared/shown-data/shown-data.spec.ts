import { render, screen } from '@testing-library/angular';

import type { ToolRequest } from '../../data/tutor';
import { ShownData } from './shown-data';

const COUNTS = {
  assigned: 4,
  passed: 2,
  submitted: 1,
  readyToSubmit: 1,
  toPass: 2,
  inProgress: 1,
  failing: 0,
  notStarted: 1,
};
const PROGRESS = { total: COUNTS, subjects: [{ ...COUNTS, subject: 'Programación' }] };

function shown(as: string, data: unknown = PROGRESS): ToolRequest {
  return { name: 'showData', arguments: { query: 'getMyProgress', as }, data };
}

describe('ShownData', () => {
  async function setup(call: ToolRequest) {
    const { container } = await render(ShownData, { inputs: { call } });
    return container as HTMLElement;
  }

  it('draws the card of the progress in a figure named by its title', async () => {
    await setup(shown('progress'));
    const figure = screen.getByRole('figure', { name: 'Tu progreso' });
    expect(figure.querySelector('app-progress-card')?.textContent).toContain('2 de 4 superados');
  });

  it('draws a bar chart', async () => {
    const element = await setup(shown('bar'));
    expect(element.querySelector('app-bar-chart')?.textContent).toContain('Programación');
  });

  it('draws a table', async () => {
    await setup(shown('table'));
    expect(screen.getByRole('table', { name: 'Tu progreso' })).toBeTruthy();
  });

  it.each([
    ['pie', '50'],
    ['donut', '16'],
  ])('draws a %s', async (as, width) => {
    const element = await setup(shown(as));
    expect(element.querySelector('app-pie-chart circle')?.getAttribute('stroke-width')).toBe(width);
  });

  it('draws nothing of data it cannot read', async () => {
    const element = await setup(shown('table', 'nothing'));
    expect(element.querySelector('figure')).toBeNull();
  });
});
