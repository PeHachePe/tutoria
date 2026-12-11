import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { MOCK_PASSWORD } from '../../src/app/data/mock/fixtures/users';
import { accountRow, chooseOwnPassword, openUsers, signInAs, signOut } from '../support/admin';
import {
  acceptDataNotice,
  LOCAL_ADMIN,
  LOCAL_STUDENT_NAMES,
  LOCAL_STUDENTS,
  otherBrowser,
  signInLocal,
  signInTeacherLocal,
  skipWelcome,
} from '../support/local';

/** The password the student chooses in «Cambiar la contraseña». */
const NEW_PASSWORD = 'una-clave-nueva';

/** The password the administration gives in the reset. */
const GIVEN_PASSWORD = 'clave-del-centro-1';

/** What the row of an account says while its password is the one the administration gave. */
const PASSWORD_PENDING = 'Aún no ha entrado a cambiar la contraseña que le diste';

/** «Cambiar la contraseña» of the user menu, with its three fields filled. */
async function changePassword(page: Page, current: string, next: string) {
  await page.getByRole('button', { name: 'Menú de usuario' }).click();
  await page.getByRole('menuitem', { name: 'Cambiar la contraseña' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cambiar la contraseña' });
  await dialog.getByLabel('Contraseña actual').fill(current);
  await dialog.getByLabel('Contraseña nueva', { exact: true }).fill(next);
  await dialog.getByLabel('Repite la contraseña nueva').fill(next);
  await dialog.getByRole('button', { name: 'Cambiar la contraseña' }).click();
  return dialog;
}

// The passwords against local Supabase (rows 7.4h2 and 7.4i3): Auth checks the current one, and
// `admin-users` and the flag `must_change_password` do the reset; the rest is in e2e/account.spec.ts
// and e2e/first-sign-in.spec.ts, with the simulated data
test.describe('contraseñas contra Supabase local', () => {
  test('la alumna cambia la suya con la actual correcta, y entra con la nueva', async ({
    page,
  }) => {
    const email = LOCAL_STUDENTS.passwordChange;
    await signInLocal(page, email);

    const wrong = await changePassword(page, 'otra-que-no-es', NEW_PASSWORD);
    await expect(wrong.getByRole('alert')).toHaveText('La contraseña actual no es correcta.');
    await wrong.getByRole('button', { name: 'Cancelar' }).click();

    const dialog = await changePassword(page, MOCK_PASSWORD, NEW_PASSWORD);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Contraseña cambiada')).toBeVisible();

    await signOut(page);
    await signInAs(page, email, MOCK_PASSWORD);
    await expect(page.getByRole('alert')).toHaveText(/Correo o contraseña incorrectos/);
    await signInAs(page, email, NEW_PASSWORD);
    await expect(page).toHaveURL(APP_PATHS.student.catalog);
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
  });

  test('la administración restablece una contraseña y la fila lleva la llave hasta que se cambia', async ({
    page,
    browser,
  }) => {
    test.slow();
    const name = LOCAL_STUDENT_NAMES.passwordReset;
    await signInTeacherLocal(page, LOCAL_ADMIN);
    await openUsers(page);
    const search = page.getByRole('searchbox', { name: 'Buscar por nombre o correo' });
    await search.fill(name);
    const row = accountRow(page, name);
    await expect(row).not.toContainText(PASSWORD_PENDING);

    await page.getByRole('button', { name: `Acciones de ${name}` }).click();
    await page.getByRole('menuitem', { name: 'Restablecer la contraseña' }).click();
    const dialog = page.getByRole('dialog', { name: 'Restablecer la contraseña' });
    await dialog.getByLabel('Contraseña nueva', { exact: true }).fill(GIVEN_PASSWORD);
    await dialog.getByRole('button', { name: 'Guardar la contraseña' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByText('Contraseña cambiada. Entrégasela en persona: la cambiará al entrar.'),
    ).toBeVisible();
    await expect(row).toContainText(PASSWORD_PENDING);

    // She enters with the given one, which only leads to choosing her own
    const student = await otherBrowser(browser);
    await student.goto(APP_PATHS.login);
    await signInAs(student, LOCAL_STUDENTS.passwordReset, MOCK_PASSWORD);
    await expect(student.getByRole('alert')).toHaveText(/Correo o contraseña incorrectos/);
    await signInAs(student, LOCAL_STUDENTS.passwordReset, GIVEN_PASSWORD);
    await chooseOwnPassword(student, GIVEN_PASSWORD);
    await acceptDataNotice(student);
    await skipWelcome(student);
    await expect(student).toHaveURL(APP_PATHS.student.catalog);
    await student.context().close();

    // The key goes once she chose her own
    await page.reload();
    await search.fill(name);
    await expect(row).toBeVisible();
    await expect(row).not.toContainText(PASSWORD_PENDING);
  });
});
