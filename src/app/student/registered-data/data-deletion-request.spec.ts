import { MatSnackBar } from '@angular/material/snack-bar';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { FakeAuthService } from '../../auth/auth-testing';
import { AuthService } from '../../data/auth-service';
import { DataError } from '../../data/data-error';
import { DataDeletionRequest } from './data-deletion-request';

const REQUESTED_AT = '2026-12-03T10:00:00.000Z';

describe('DataDeletionRequest', () => {
  let auth: FakeAuthService;

  async function renderRequest() {
    auth ??= new FakeAuthService();
    const view = await render(DataDeletionRequest, {
      providers: [{ provide: AuthService, useValue: auth }],
    });
    await view.fixture.whenStable();
    return view;
  }

  beforeEach(() => {
    auth = new FakeAuthService();
  });

  /** Clicks the button and answers the confirmation with `answer`. */
  async function ask(answer: 'Solicitar la baja' | 'Cancelar'): Promise<void> {
    await userEvent.click(screen.getByRole('button', { name: 'Solicitar la baja de mis datos' }));
    await userEvent.click(await screen.findByRole('button', { name: answer }));
  }

  it('asks for it after a confirmation that says what happens, and then says when', async () => {
    auth.requestDataDeletion.mockResolvedValue(REQUESTED_AT);
    const view = await renderRequest();

    await userEvent.click(screen.getByRole('button', { name: 'Solicitar la baja de mis datos' }));
    const dialog = await screen.findByRole('dialog', { name: '¿Solicitar la baja de tus datos?' });
    expect(dialog.textContent).toContain('dejarás de poder entrar');
    await userEvent.click(screen.getByRole('button', { name: 'Solicitar la baja' }));
    await view.fixture.whenStable();

    expect(auth.requestDataDeletion).toHaveBeenCalledOnce();
    expect(screen.getByRole('status').textContent).toContain(
      'Pediste la baja de tus datos el 3 de diciembre de 2026',
    );
    expect(screen.queryByRole('button', { name: 'Solicitar la baja de mis datos' })).toBeNull();
  });

  it('asks for nothing when the student cancels', async () => {
    const view = await renderRequest();

    await ask('Cancelar');
    await view.fixture.whenStable();

    expect(auth.requestDataDeletion).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Solicitar la baja de mis datos' })).toBeTruthy();
  });

  it('shows the request made before, without the button', async () => {
    auth.dataDeletionRequest.mockResolvedValue(REQUESTED_AT);
    await renderRequest();

    expect(screen.getByRole('status').textContent).toContain('el 3 de diciembre de 2026');
    expect(screen.queryByRole('button', { name: 'Solicitar la baja de mis datos' })).toBeNull();
  });

  it('keeps the button when the request could not be read: asking twice does no harm', async () => {
    auth.dataDeletionRequest.mockRejectedValue(new DataError('network'));
    await renderRequest();

    expect(screen.getByRole('button', { name: 'Solicitar la baja de mis datos' })).toBeTruthy();
  });

  it('says so when it cannot be sent, and lets the student try again', async () => {
    auth.requestDataDeletion.mockRejectedValue(new DataError('network'));
    const open = vi.spyOn(MatSnackBar.prototype, 'open');
    const view = await renderRequest();

    await ask('Solicitar la baja');
    await view.fixture.whenStable();

    expect(open).toHaveBeenCalledWith('No se ha podido enviar la petición. Inténtalo de nuevo.');
    const button = screen.getByRole('button', { name: 'Solicitar la baja de mis datos' });
    expect(button.hasAttribute('disabled')).toBe(false);
  });
});
