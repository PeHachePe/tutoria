import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { AnswerRating } from './answer-rating';

describe('AnswerRating', () => {
  async function setup(inputs: { helpful?: boolean; ask?: boolean; failed?: boolean } = {}) {
    const rated = vi.fn();
    await render(AnswerRating, { inputs, on: { rated } });
    return { rated };
  }

  const yes = () => screen.getByRole('button', { name: 'Sí, me ha ayudado' });
  const no = () => screen.getByRole('button', { name: 'No me ha ayudado' });

  it('asks in words under the answer the student is looking at', async () => {
    await setup({ ask: true });
    expect(screen.getByText('¿Te ha ayudado?')).toBeTruthy();
    expect(screen.getByRole('group', { name: '¿Te ha ayudado? Lo verá tu docente.' })).toBeTruthy();
  });

  it('is only the two thumbs under the earlier answers', async () => {
    await setup();
    expect(screen.queryAllByText('¿Te ha ayudado?')).toHaveLength(0);
    expect(screen.getByRole('group', { name: '¿Te ha ayudado? Lo verá tu docente.' })).toBeTruthy();
  });

  it('says with a thumb whether the answer helped', async () => {
    const { rated } = await setup();
    expect(yes().getAttribute('aria-pressed')).toBe('false');

    await userEvent.click(yes());
    expect(rated).toHaveBeenCalledWith(true);

    await userEvent.click(no());
    expect(rated).toHaveBeenCalledWith(false);
  });

  it('shows the chosen thumb pressed and filled', async () => {
    await setup({ helpful: false });
    expect(no().getAttribute('aria-pressed')).toBe('true');
    expect(yes().getAttribute('aria-pressed')).toBe('false');
    expect(no().querySelector('mat-icon')?.className).toContain('FILL');
  });

  it('takes the rating back when the same thumb is pressed again', async () => {
    const { rated } = await setup({ helpful: true });
    await userEvent.click(yes());
    expect(rated).toHaveBeenCalledWith(null);
  });

  it('says when the rating could not be saved', async () => {
    await setup({ helpful: true, failed: true });
    expect(screen.getByRole('alert').textContent).toContain('No se pudo guardar');
  });
});
