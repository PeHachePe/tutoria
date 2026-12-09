import { signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { DataError } from '../../data/data-error';
import { TutorStore } from '../workspace/tutor-store';
import { MascotConversation } from './mascot-conversation';
import { SettingsStore } from './settings-store';

describe('MascotConversation', () => {
  let mascotHistory: ReturnType<typeof signal<boolean>>;
  let clearConversation: ReturnType<typeof vi.fn<TutorStore['clearConversation']>>;
  let snack: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    mascotHistory = signal(true);
    clearConversation = vi.fn<TutorStore['clearConversation']>(() => Promise.resolve());
    snack = vi.spyOn(MatSnackBar.prototype, 'open');
  });

  afterEach(() => vi.restoreAllMocks());

  async function renderPrivacy() {
    await render(MascotConversation, {
      providers: [
        {
          provide: SettingsStore,
          useValue: { mascotHistory, setMascotHistory: (on: boolean) => mascotHistory.set(on) },
        },
        { provide: TutorStore, useValue: { clearConversation } },
      ],
    });
    return userEvent.setup();
  }

  /** «Borrar la conversación general», and the dialog that asks first, once it has the focus. */
  async function askToClear(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
    await user.click(screen.getByRole('button', { name: 'Borrar la conversación general' }));
    const dialog = await screen.findByRole('dialog');
    await vi.waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    return dialog;
  }

  it('keeps the conversation in the account until told not to, and says what each means', async () => {
    const user = await renderPrivacy();
    const keep = screen.getByRole('switch', { name: 'Guardar la conversación en tu cuenta' });

    expect(keep.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/solo dura mientras tengas abierta esta pestaña/)).toBeTruthy();

    await user.click(keep);

    expect(mascotHistory()).toBe(false);
  });

  it('deletes all of it only after saying that everything goes', async () => {
    const user = await renderPrivacy();

    const dialog = await askToClear(user);
    expect(
      within(dialog).getByText('¿Borrar toda la conversación general con la mascota?'),
    ).toBeTruthy();
    expect(within(dialog).getByText(/No se puede deshacer/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Borrar todo' }));

    await vi.waitFor(() => expect(snack).toHaveBeenCalledWith('Conversación borrada.'));
    expect(clearConversation).toHaveBeenCalledTimes(1);
  });

  it('deletes nothing when cancelled', async () => {
    const user = await renderPrivacy();

    const dialog = await askToClear(user);
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(clearConversation).not.toHaveBeenCalled();
  });

  it('says when it could not delete it', async () => {
    clearConversation.mockRejectedValue(new DataError('network', 'Offline'));
    const user = await renderPrivacy();

    const dialog = await askToClear(user);
    await user.click(within(dialog).getByRole('button', { name: 'Borrar todo' }));

    await vi.waitFor(() =>
      expect(snack).toHaveBeenCalledWith(
        'No se ha podido borrar la conversación. Inténtalo de nuevo.',
      ),
    );
  });
});
