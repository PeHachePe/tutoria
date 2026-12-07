import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { SuggestedReplies } from './suggested-replies';

describe('SuggestedReplies', () => {
  async function setup(disabled = false) {
    const pick = vi.fn();
    const other = vi.fn();
    await render(SuggestedReplies, {
      inputs: { replies: ['Ponme el siguiente', '¿Cuándo entrego?'], disabled },
      on: { pick, other },
    });
    return { pick, other };
  }

  it('sends a reply with a click', async () => {
    const { pick } = await setup();
    expect(screen.getByRole('list', { name: 'Respuestas sugeridas' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: '¿Cuándo entrego?' }));
    expect(pick).toHaveBeenCalledWith('¿Cuándo entrego?');
  });

  it('goes to the field for another reply, also while the tutor answers', async () => {
    const { pick, other } = await setup(true);
    const reply = screen.getByRole('button', { name: 'Ponme el siguiente' }) as HTMLButtonElement;
    expect(reply.disabled).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Otra respuesta' }));
    expect(other).toHaveBeenCalled();
    expect(pick).not.toHaveBeenCalled();
  });
});
