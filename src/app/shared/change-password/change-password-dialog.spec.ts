import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { firstValueFrom } from 'rxjs';

import { FakeAuthService } from '../../auth/auth-testing';
import { AuthService } from '../../data/auth-service';
import { DataError, type DataErrorKind } from '../../data/data-error';
import { ChangePasswordDialog } from './change-password-dialog';

describe('ChangePasswordDialog', () => {
  let auth: FakeAuthService;

  async function open() {
    auth = new FakeAuthService();
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: auth }] });
    const ref = TestBed.inject(MatDialog).open<ChangePasswordDialog, undefined, boolean>(
      ChangePasswordDialog,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Cambiar la contraseña' });
    // The dialog moves the focus in once open: typing before that loses the keys after the move
    await vi.waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    const inDialog = within(dialog);
    return {
      ref,
      inDialog,
      current: inDialog.getByLabelText(/^Contraseña actual/) as HTMLInputElement,
      next: inDialog.getByLabelText(/^Contraseña nueva/) as HTMLInputElement,
      repeated: inDialog.getByLabelText(/^Repite la contraseña nueva/) as HTMLInputElement,
      submit: () =>
        userEvent.click(inDialog.getByRole('button', { name: 'Cambiar la contraseña' })),
    };
  }

  async function fill(
    fields: { current: HTMLInputElement; next: HTMLInputElement; repeated: HTMLInputElement },
    current: string,
    next: string,
    repeated = next,
  ): Promise<void> {
    await userEvent.type(fields.current, current);
    await userEvent.type(fields.next, next);
    await userEvent.type(fields.repeated, repeated);
  }

  it('asks for the current one and the new one twice, with the hints of a password manager', async () => {
    const { current, next, repeated, inDialog } = await open();

    expect(current.autocomplete).toBe('current-password');
    expect(next.autocomplete).toBe('new-password');
    expect(repeated.autocomplete).toBe('new-password');
    expect(inDialog.getByText('Entre 8 y 64 caracteres')).toBeTruthy();
  });

  it('changes it and closes with true', async () => {
    const fields = await open();
    const closed = firstValueFrom(fields.ref.afterClosed());

    await fill(fields, 'actual', 'nueva-clave');
    await fields.submit();

    expect(auth.changePassword).toHaveBeenCalledWith('actual', 'nueva-clave');
    await expect(closed).resolves.toBe(true);
  });

  it('says what is missing and focuses the first field, without sending', async () => {
    const fields = await open();

    await fields.submit();

    expect(fields.inDialog.getByText('Escribe tu contraseña actual')).toBeTruthy();
    expect(fields.inDialog.getByText('Escribe la contraseña nueva')).toBeTruthy();
    expect(
      fields.inDialog.getByText('Repite la contraseña nueva', { selector: 'mat-error' }),
    ).toBeTruthy();
    expect(document.activeElement).toBe(fields.current);
    expect(auth.changePassword).not.toHaveBeenCalled();
  });

  it.each([
    ['too short', 'corta', 'Al menos 8 caracteres'],
    ['the same as the current one', 'actual-clave', 'La nueva tiene que ser distinta de la actual'],
    // A longer one cannot be typed: the field takes its `maxlength` from the schema
  ])('rejects a new one %s', async (_case, next, message) => {
    const fields = await open();

    await fill(fields, 'actual-clave', next);
    await fields.submit();

    expect(fields.inDialog.getByText(message)).toBeTruthy();
    expect(auth.changePassword).not.toHaveBeenCalled();
  });

  it('rejects a repetition that does not match', async () => {
    const fields = await open();

    await fill(fields, 'actual', 'nueva-clave', 'nueva-clavo');
    await fields.submit();

    expect(fields.inDialog.getByText('No coincide con la nueva')).toBeTruthy();
    expect(auth.changePassword).not.toHaveBeenCalled();
  });

  it('shows and hides the three together, to compare them', async () => {
    const { inDialog, current, next, repeated } = await open();

    await userEvent.click(inDialog.getByRole('button', { name: 'Mostrar las contraseñas' }));
    expect([current.type, next.type, repeated.type]).toEqual(['text', 'text', 'text']);

    await userEvent.click(inDialog.getByRole('button', { name: 'Ocultar las contraseñas' }));
    expect([current.type, next.type, repeated.type]).toEqual(['password', 'password', 'password']);
  });

  it.each<[DataErrorKind | 'other', string]>([
    ['unauthorized', 'La contraseña actual no es correcta.'],
    ['invalid', 'Esa contraseña no se admite: prueba con otra con menos tildes o emojis.'],
    ['rate_limited', 'Demasiados intentos seguidos. Espera un poco y vuelve a probar.'],
    ['network', 'Sin conexión: comprueba la red e inténtalo de nuevo.'],
    ['unknown', 'No se ha podido guardar. Inténtalo de nuevo.'],
    ['other', 'No se ha podido guardar. Inténtalo de nuevo.'],
  ])('stays open and says why when the server answers %s', async (kind, message) => {
    const fields = await open();
    auth.changePassword.mockRejectedValueOnce(
      kind === 'other' ? new Error('boom') : new DataError(kind),
    );

    await fill(fields, 'actual', 'nueva-clave');
    await fields.submit();

    expect((await fields.inDialog.findByRole('alert')).textContent).toContain(message);
    expect(screen.queryByRole('dialog')).toBeTruthy();
  });

  it('says "Guardando…" while the server answers', async () => {
    const fields = await open();
    auth.changePassword.mockReturnValue(new Promise(() => undefined));

    await fill(fields, 'actual', 'nueva-clave');
    await fields.submit();

    const saving = fields.inDialog.getByRole('button', { name: 'Guardando…' }) as HTMLButtonElement;
    expect(saving.disabled).toBe(true);
  });
});
