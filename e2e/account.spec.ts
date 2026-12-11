import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../src/app/core/app-paths';
import { MOCK_PASSWORD } from '../src/app/data/mock/fixtures/users';
import { signInAs, signOut } from './support/admin';
import { A11Y, expectNoAxeViolations } from './support/axe';
import { MOCK_DB_KEY, startAs, USERS } from './support/session';

/** Lucía, the student of the demo accounts (`USERS.student`). */
const STUDENT_EMAIL = 'lucia.martin@tutoria.test';

/** The password each profile chooses in the tests, other than the shared one of the seed. */
const NEW_PASSWORD = 'una-clave-nueva';

/** The simulated data lives in the keys of the mock: what stays when the «other browser» opens. */
const MOCK_KEY_PREFIX = 'tutoria.mock-';

/** The three profiles, each with the account to sign in with and the page they land on. */
const PROFILES = [
  { role: 'alumna', user: USERS.student, email: STUDENT_EMAIL, home: APP_PATHS.student.catalog },
  {
    role: 'docente',
    user: USERS.teacher,
    email: 'marta.ibanez@tutoria.test',
    home: APP_PATHS.teacher.live,
  },
  {
    role: 'administración',
    user: USERS.admin,
    email: 'admin@tutoria.test',
    home: APP_PATHS.admin.users,
  },
] as const;

/** «Cambiar la contraseña» of the user menu, which every profile has. */
async function openPasswordDialog(page: Page) {
  await page.getByRole('button', { name: 'Menú de usuario' }).click();
  await page.getByRole('menuitem', { name: 'Cambiar la contraseña' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cambiar la contraseña' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Fills the three fields of the dialog (the button that shows them is not a field). */
async function fillPasswords(
  page: Page,
  { current, next, repeated = next }: { current: string; next: string; repeated?: string },
): Promise<void> {
  const dialog = page.getByRole('dialog', { name: 'Cambiar la contraseña' });
  await dialog.getByLabel('Contraseña actual').fill(current);
  await dialog.getByLabel('Contraseña nueva', { exact: true }).fill(next);
  await dialog.getByLabel('Repite la contraseña nueva').fill(repeated);
}

/**
 * Another browser with the same simulated data: the preferences of this one (theme, colour,
 * language and the student's settings) are gone and the account is all that is left of them.
 */
async function openInAnotherBrowser(page: Page): Promise<void> {
  await page.evaluate((keep) => {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(keep)) localStorage.removeItem(key);
    }
  }, MOCK_KEY_PREFIX);
  await page.goto(APP_PATHS.login);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/**
 * The account as the seed leaves it, with nothing saved: starting a session saves the preferences
 * of the browser in an account that has none, so the first time has to be put back.
 */
async function forgetPreferences(page: Page, userId: string): Promise<void> {
  await page.evaluate(
    ({ key, userId }) => {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as {
        tables: { preferences: Record<string, unknown> };
      };
      delete saved.tables.preferences[userId];
      localStorage.setItem(key, JSON.stringify(saved));
    },
    { key: MOCK_DB_KEY, userId },
  );
}

/** Chooses a mode or a colour in the theme menu of the bar. */
async function chooseInBar(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Cambiar el tema' }).click();
  await page.getByRole('menuitemradio', { name, exact: true }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
}

// The account of the user (step 7.4h2, D-127 and D-128): their password and their preferences
test.describe('cuenta', () => {
  test.describe('cambiar la contraseña', () => {
    for (const { role, user, email, home } of PROFILES) {
      test(`la ${role} la cambia desde el menú de usuario, y entra con la nueva`, async ({
        page,
      }) => {
        await startAs(page, user);
        await page.goto(home);
        const dialog = await openPasswordDialog(page);

        // The current one wrong: it says so, the dialog stays open and the session goes on
        await fillPasswords(page, { current: 'otra', next: NEW_PASSWORD });
        await dialog.getByRole('button', { name: 'Cambiar la contraseña' }).click();
        await expect(dialog.getByRole('alert')).toHaveText('La contraseña actual no es correcta.');
        await expect(dialog).toBeVisible();
        await expect(page).toHaveURL(home);

        await fillPasswords(page, { current: MOCK_PASSWORD, next: NEW_PASSWORD });
        await dialog.getByRole('button', { name: 'Cambiar la contraseña' }).click();
        await expect(dialog).toHaveCount(0);
        await expect(page.getByText('Contraseña cambiada')).toBeVisible();
        await expect(page).toHaveURL(home);

        await signOut(page);
        await signInAs(page, email, MOCK_PASSWORD);
        await expect(page.getByRole('alert')).toHaveText(/Correo o contraseña incorrectos/);
        await signInAs(page, email, NEW_PASSWORD);
        await expect(page).toHaveURL(home);
      });
    }

    test('en los Ajustes de la alumna, «Cuenta» abre el mismo diálogo, con el foco en la contraseña actual', async ({
      page,
    }) => {
      await startAs(page, USERS.student);
      await page.goto(APP_PATHS.student.settings);
      const account = page.getByRole('region', { name: 'Cuenta' });
      await expect(account).toContainText(`Entras con ${STUDENT_EMAIL}.`);

      await account.getByRole('button', { name: 'Cambiar la contraseña' }).click();

      const dialog = page.getByRole('dialog', { name: 'Cambiar la contraseña' });
      await expect(dialog.getByLabel('Contraseña actual')).toBeFocused();
      await dialog.getByRole('button', { name: 'Cancelar' }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByText('Contraseña cambiada')).toHaveCount(0);
    });

    test('dice qué falta o qué no cuadra antes de enviar, y deja ver las tres contraseñas', async ({
      page,
    }) => {
      await startAs(page, USERS.student);
      await page.goto(APP_PATHS.student.catalog);
      const dialog = await openPasswordDialog(page);

      await dialog.getByRole('button', { name: 'Cambiar la contraseña' }).click();
      await expect(dialog.getByText('Escribe tu contraseña actual')).toBeVisible();
      await expect(dialog.getByText('Escribe la contraseña nueva')).toBeVisible();
      // The label of the field and the error under it
      await expect(dialog.getByText('Repite la contraseña nueva', { exact: true })).toHaveCount(2);
      await expect(dialog.getByLabel('Contraseña actual')).toBeFocused();

      // Each wrong one under its field once it is sent
      await fillPasswords(page, { current: NEW_PASSWORD, next: NEW_PASSWORD });
      await dialog.getByRole('button', { name: 'Cambiar la contraseña' }).click();
      await expect(dialog.getByText('La nueva tiene que ser distinta de la actual')).toBeVisible();

      await fillPasswords(page, { current: MOCK_PASSWORD, next: 'corta' });
      await dialog.getByRole('button', { name: 'Cambiar la contraseña' }).click();
      await expect(dialog.getByText(/^Al menos \d+ caracteres$/)).toBeVisible();

      await fillPasswords(page, { current: MOCK_PASSWORD, next: NEW_PASSWORD, repeated: 'otra' });
      await dialog.getByRole('button', { name: 'Cambiar la contraseña' }).click();
      await expect(dialog.getByText('No coincide con la nueva')).toBeVisible();

      await expect(dialog.getByLabel('Contraseña actual')).toHaveAttribute('type', 'password');
      await dialog.getByRole('button', { name: 'Mostrar las contraseñas' }).click();
      await expect(dialog.getByLabel('Contraseña actual')).toHaveAttribute('type', 'text');
      await expect(dialog.getByLabel('Repite la contraseña nueva')).toHaveAttribute('type', 'text');
      await dialog.getByRole('button', { name: 'Ocultar las contraseñas' }).click();
      await expect(dialog.getByLabel('Contraseña actual')).toHaveAttribute('type', 'password');
    });

    test('accesibilidad: el diálogo pasa axe vacío y con sus errores', A11Y, async ({ page }) => {
      test.slow();
      await startAs(page, USERS.student);
      await page.goto(APP_PATHS.student.settings);
      await page.getByRole('button', { name: 'Cambiar la contraseña' }).click();
      const dialog = page.getByRole('dialog', { name: 'Cambiar la contraseña' });
      await expect(dialog).toBeVisible();
      await expectNoAxeViolations(page, 'diálogo de la contraseña');

      await fillPasswords(page, { current: 'otra', next: NEW_PASSWORD, repeated: 'distinta' });
      await dialog.getByRole('button', { name: 'Cambiar la contraseña' }).click();
      await expect(dialog.getByText('No coincide con la nueva')).toBeVisible();
      await expectNoAxeViolations(page, 'diálogo de la contraseña con un error');

      await fillPasswords(page, { current: 'otra', next: NEW_PASSWORD });
      await dialog.getByRole('button', { name: 'Cambiar la contraseña' }).click();
      await expect(dialog.getByRole('alert')).toBeVisible();
      await expectNoAxeViolations(page, 'diálogo de la contraseña con la actual incorrecta');
    });
  });

  test.describe('las preferencias en la cuenta', () => {
    // Lucía has seen the notice on her data and the welcome, which would cover the settings; she
    // signs out to start at the login, with the account of the seed that has saved nothing yet
    test.beforeEach(async ({ page }) => {
      await startAs(page, USERS.student);
      await page.goto(APP_PATHS.student.catalog);
      await signOut(page);
      await forgetPreferences(page, USERS.student);
      // A new page, as when the account is first used from this browser
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: 'Acceso' })).toBeVisible();
    });

    test('el modo oscuro elegido en el acceso pasa a la cuenta la primera vez', async ({
      page,
    }) => {
      await chooseInBar(page, 'Tema oscuro');
      await signInAs(page, STUDENT_EMAIL, MOCK_PASSWORD);
      await expect(page).toHaveURL(APP_PATHS.student.catalog);
      await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');

      // Another browser has no theme of its own: the dark one is the account's
      await signOut(page);
      await openInAnotherBrowser(page);
      await expect(page.locator('html')).not.toHaveCSS('color-scheme', 'dark');
      await signInAs(page, STUDENT_EMAIL, MOCK_PASSWORD);
      await expect(page).toHaveURL(APP_PATHS.student.catalog);
      await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
    });

    test('el tema, el color y un ajuste del alumno cambiados siguen al entrar desde otro navegador', async ({
      page,
    }) => {
      await signInAs(page, STUDENT_EMAIL, MOCK_PASSWORD);
      await expect(page).toHaveURL(APP_PATHS.student.catalog);
      await page.goto(APP_PATHS.student.settings);
      await page.getByRole('radio', { name: 'Oscuro' }).click();
      await page.getByRole('radio', { name: 'Azul', exact: true }).click();
      await page.getByRole('switch', { name: 'Pajarita de cuadros' }).click();
      await page.getByRole('radio', { name: 'Reducidas' }).click();
      await expect(page.getByRole('switch', { name: 'Pajarita de cuadros' })).not.toBeChecked();

      await signOut(page);
      await openInAnotherBrowser(page);
      await expect(page.locator('html')).not.toHaveAttribute('data-palette');
      await signInAs(page, STUDENT_EMAIL, MOCK_PASSWORD);
      await expect(page).toHaveURL(APP_PATHS.student.catalog);

      await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
      await expect(page.locator('html')).toHaveAttribute('data-palette', 'blue');
      await page.goto(APP_PATHS.student.settings);
      await expect(page.getByRole('radio', { name: 'Oscuro' })).toBeChecked();
      await expect(page.getByRole('radio', { name: 'Azul', exact: true })).toBeChecked();
      await expect(page.getByRole('radio', { name: 'Reducidas' })).toBeChecked();
      await expect(page.getByRole('switch', { name: 'Pajarita de cuadros' })).not.toBeChecked();
    });

    test('al cerrar sesión, el acceso vuelve al tema, el color y el idioma que tenía', async ({
      page,
    }) => {
      await signInAs(page, STUDENT_EMAIL, MOCK_PASSWORD);
      await expect(page).toHaveURL(APP_PATHS.student.catalog);
      await page.goto(APP_PATHS.student.settings);
      await page.getByRole('radio', { name: 'Oscuro' }).click();
      await page.getByRole('radio', { name: 'Violeta', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('data-palette', 'violet');
      await page.getByRole('radio', { name: 'English' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');

      await page.getByRole('button', { name: 'User menu' }).click();
      await page.getByRole('menuitem', { name: 'Sign out' }).click();

      // The login as the browser had it before: Spanish, the brand colour and the system theme
      await expect(page).toHaveURL(APP_PATHS.login);
      await expect(page.getByRole('heading', { level: 1, name: 'Acceso' })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', 'es');
      await expect(page.locator('html')).not.toHaveAttribute('data-palette');
      await expect(page.locator('html')).not.toHaveCSS('color-scheme', 'dark');
    });

    test('con la cuenta en catalán, entrar abre la página en catalán', async ({ page }) => {
      await signInAs(page, STUDENT_EMAIL, MOCK_PASSWORD);
      await expect(page).toHaveURL(APP_PATHS.student.catalog);
      await page.goto(APP_PATHS.student.settings);
      await page.getByRole('radio', { name: 'Català' }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
      await page.getByRole('button', { name: "Menú d'usuari" }).click();
      await page.getByRole('menuitem', { name: 'Tanca la sessió' }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'es');

      await openInAnotherBrowser(page);
      await expect(page.getByRole('heading', { level: 1, name: 'Acceso' })).toBeVisible();
      await signInAs(page, STUDENT_EMAIL, MOCK_PASSWORD);

      await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
      await expect(page).toHaveURL(APP_PATHS.student.catalog);
      await expect(page.getByRole('heading', { level: 1, name: 'Exercicis' })).toBeVisible();
    });
  });
});
