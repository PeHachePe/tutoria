import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { SuggestedReplies } from './suggested-replies';

describe('SuggestedReplies', () => {
  async function setup(disabled = false) {
    const pick = vi.fn();
    await render(SuggestedReplies, {
      inputs: { replies: ['Ponme el siguiente', '¿Cuándo entrego?'], disabled },
      on: { pick },
    });
    return { pick };
  }

  it('sends a reply with a click', async () => {
    const { pick } = await setup();
    expect(screen.getByRole('list', { name: 'Respuestas sugeridas' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: '¿Cuándo entrego?' }));
    expect(pick).toHaveBeenCalledWith('¿Cuándo entrego?');
  });

  it('sends nothing while the tutor answers, and has no button of its own for another reply', async () => {
    const { pick } = await setup(true);
    const reply = screen.getByRole('button', { name: 'Ponme el siguiente' }) as HTMLButtonElement;
    expect(reply.disabled).toBe(true);
    await userEvent.click(reply);
    expect(pick).not.toHaveBeenCalled();
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Otra respuesta' })).toBeNull();
  });
});
