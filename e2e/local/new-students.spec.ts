import { expect, test } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { accountRow, chooseOwnPassword, openUsers, signInAs, signOut } from '../support/admin';
import { acceptDataNotice, LOCAL_ADMIN, signInTeacherLocal } from '../support/local';

/** An account that is not in the seed. */
const NEW_STUDENT = { name: 'Elena Prieto Vidal', email: 'elena.prieto@tutoria.test' } as const;

/**
 * 1.º DAM B of this year, Javier's: no test of Marta counts its students. Exactly this year: the
 * test of Duplicar may add the one of 2027/28 in parallel.
 */
const CLASS_LABEL = '1.º DAM B · 2026/27';

/** A subject of 1.º DAM B that 1.º DAW A does not have: her catalog shows it once enrolled. */
const DAM_SUBJECT = 'Programación avanzada';

// «Alta de varios alumnos» against local Supabase (ficha 10): the real `admin-users` creates the
// account in Auth, the enrollment is a row of the database, and the new student signs in with what
// the dialog gave
test.describe('alta y matrícula contra Supabase local', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('la administración crea una alumna y la matricula, y ella entra y ve su asignatura', async ({
    page,
  }) => {
    test.slow();
    await signInTeacherLocal(page, LOCAL_ADMIN);
    await openUsers(page);
    await page.getByRole('button', { name: 'Alta de varios…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Alta de varios alumnos' });
    await dialog
      .getByRole('textbox', { name: 'Nombre y correo, uno por línea' })
      .fill(`${NEW_STUDENT.name};${NEW_STUDENT.email}`);
    await dialog.getByRole('button', { name: 'Comprobar la lista' }).click();
    await dialog.getByRole('combobox', { name: 'Matricular en una clase' }).click();
    await page.getByRole('option', { name: CLASS_LABEL, exact: true }).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);

    const created = page.waitForResponse(
      (response) =>
        response.url().includes('/functions/v1/admin-users') &&
        response.request().method() === 'POST',
    );
    await dialog.getByRole('button', { name: 'Crear 1 cuenta' }).click();
    expect((await created).ok()).toBe(true);
    await expect(dialog.getByRole('status')).toContainText(
      `1 cuenta creada y matriculada en ${CLASS_LABEL}`,
    );
    const password =
      (await dialog
        .getByRole('list', { name: 'Cuentas creadas' })
        .getByRole('listitem')
        .locator('code')
        .textContent()) ?? '';
    expect(password).not.toBe('');
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await page
      .getByRole('dialog', { name: '¿Cerrar sin guardar las contraseñas?' })
      .getByRole('button', { name: 'Cerrar sin guardarlas' })
      .click();

    // Read again from the database: the account and its class
    await page.reload();
    await page.getByRole('searchbox', { name: 'Buscar por nombre o correo' }).fill('elena.prieto');
    await expect(accountRow(page, NEW_STUDENT.name)).toContainText('1.º DAM B');

    await signOut(page);
    await signInAs(page, NEW_STUDENT.email, password);
    // A new account chooses its own password first (7.4i3)
    await chooseOwnPassword(page, password);
    await expect.poll(() => new URL(page.url()).pathname).toBe(APP_PATHS.student.catalog);
    await acceptDataNotice(page);
    await expect(page.getByRole('main').getByText(DAM_SUBJECT).first()).toBeVisible();
  });
});
