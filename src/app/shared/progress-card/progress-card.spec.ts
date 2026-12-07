import { render, screen } from '@testing-library/angular';

import type { ProgressLine } from '../shown-data/data-view';
import { ProgressCard } from './progress-card';

function line(name: string | null, values: Partial<ProgressLine> = {}): ProgressLine {
  return {
    name,
    assigned: 10,
    passed: 4,
    submitted: 3,
    readyToSubmit: 1,
    toPass: 6,
    inProgress: 2,
    failing: 1,
    notStarted: 3,
    percent: 40,
    ...values,
  };
}

describe('ProgressCard', () => {
  async function setup(total: ProgressLine, subjects: readonly ProgressLine[] = []) {
    const { container } = await render(ProgressCard, { inputs: { total, subjects } });
    return container as HTMLElement;
  }

  function readyBox(): HTMLElement {
    return screen.getByText('Listos para entregar').parentElement as HTMLElement;
  }

  it('says what is passed, with a bar, and what is ready to submit highlighted', async () => {
    const element = await setup(line(null));
    expect(screen.getByText('4 de 10 superados')).toBeTruthy();
    expect((element.querySelector('[style]') as HTMLElement).style.width).toBe('40%');
    expect(readyBox().textContent).toContain('Listos para entregar: 1');
    expect(readyBox().classList).toContain('bg-primary-container');
    expect(element.textContent?.replace(/\s+/g, ' ')).toContain(
      'Entregados: 3 · Por superar: 6 (a medias: 2, con fallos: 1, sin empezar: 3)',
    );
  });

  it('keeps what is ready to submit quiet when there is none, and no subjects for one', async () => {
    await setup(line(null, { readyToSubmit: 0 }), [line('Programación')]);
    expect(readyBox().classList).toContain('bg-surface-container');
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('lists each subject when there are several, with what each has ready', async () => {
    await setup(line(null), [
      line('Programación', { passed: 3, assigned: 6 }),
      line('Web', { passed: 1, assigned: 4, readyToSubmit: 0 }),
    ]);
    expect(screen.getByRole('list', { name: 'Por asignatura' })).toBeTruthy();
    expect(
      screen.getAllByRole('listitem').map((each) => each.textContent?.replace(/\s+/g, ' ').trim()),
    ).toEqual(['Programación: 3 de 6, · listos: 1', 'Web: 1 de 4']);
  });
});
