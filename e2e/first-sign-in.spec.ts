import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../src/app/core/app-paths';
import { MOCK_PASSWORD } from '../src/app/data/mock/fixtures/users';
import { OWN_PASSWORD, openUsers, signInAs } from './support/admin';
import { A11Y, expectNoAxeViolations } from './support/axe';
import { waitForGlobe } from './support/guide';
import { openSecondTab, startAs, USERS } from './support/session';

/** Claudia, the «Primer acceso» account of the demo: the administration just gave her a password. */
const CLAUDIA_EMAIL = 'claudia.ferrer@tutoria.test';

/** The password the administration gives in the reset. */
const NEW_PASSWORD = 'clave-del-centro-1';

const NOTICE = { name: 'Antes de empezar: tus datos' } as const;

/** The three fields of «Elige tu contraseña». */
function fields(page: Page, given: string, own: string) {
  return {
    fill: async () => {
      await page.getByLabel('Contraseña que te dio el centro').fill(given);
      await page.getByLabel('Contraseña nueva', { exact: true }).fill(own);
      await page.getByLabel('Repite la contraseña nueva').fill(own);
    },
    save: () => page.getByRole('button', { name: 'Guardar y entrar' }).click(),
  };
}

// The first sign-in with the password the administration gave (step 7.4i3, D-151, ficha 01), with
// the simulated data; the one against local Supabase is in e2e/local
test.describe('primer acceso', () => {
  test.beforeEach(async ({ page }) => {
    await startAs(page, null);
    await page.goto(APP_PATHS.login);
    await signInAs(page, CLAUDIA_EMAIL, MOCK_PASSWORD);
    await expect(page).toHaveURL(new RegExp(`${APP_PATHS.passwordChange}(\\?|$)`));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Elige tu contraseña' }),
    ).toBeVisible();
  });

  test(
    'accesibilidad: pasa axe vacío y con la contraseña dada incorrecta',
    A11Y,
    async ({ page }) => {
      test.slow();
      await expectNoAxeViolations(page, 'elige tu contraseña');

      await fields(page, 'otra', OWN_PASSWORD).fill();
      await fields(page, 'otra', OWN_PASSWORD).save();
      await expect(page.getByRole('alert')).toHaveText(/La contraseña actual no es correcta\./);
      await expectNoAxeViolations(page, 'elige tu contraseña con la dada incorrecta');
    },
  );

  test('entrar lleva a elegirla y no deja ir a otra página del área', async ({ page }) => {
    await expect(
      page.getByText('Entras como Claudia Ferrer Ruiz (claudia.ferrer@tutoria.test).'),
    ).toBeVisible();

    for (const path of [
      APP_PATHS.student.catalog,
      APP_PATHS.student.settings,
      APP_PATHS.student.data,
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${APP_PATHS.passwordChange}(\\?|$)`));
      await expect(
        page.getByRole('heading', { level: 1, name: 'Elige tu contraseña' }),
      ).toBeVisible();
    }
  });

  test('con la dada incorrecta lo dice y se queda; con la correcta entra, con el aviso y la bienvenida', async ({
    page,
  }) => {
    await fields(page, 'otra', OWN_PASSWORD).fill();
    await fields(page, 'otra', OWN_PASSWORD).save();
    await expect(page.getByRole('alert')).toHaveText(/La contraseña actual no es correcta\./);
    await expect(page).toHaveURL(new RegExp(`${APP_PATHS.passwordChange}(\\?|$)`));

    await fields(page, MOCK_PASSWORD, OWN_PASSWORD).fill();
    await fields(page, MOCK_PASSWORD, OWN_PASSWORD).save();

    await expect(page).toHaveURL(APP_PATHS.student.catalog);
    await expect(page.getByText('Contraseña cambiada')).toBeVisible();
    await expect(page.getByRole('dialog', NOTICE)).toBeVisible();
    await page.getByRole('button', { name: 'Entendido' }).click();
    expect((await waitForGlobe(page)).title).toBe('¡Hola, Claudia!');
  });

  test('tras elegirla, al volver a entrar va directo al catálogo, y la de antes ya no sirve', async ({
    page,
  }) => {
    await fields(page, MOCK_PASSWORD, OWN_PASSWORD).fill();
    await fields(page, MOCK_PASSWORD, OWN_PASSWORD).save();
    await expect(page).toHaveURL(APP_PATHS.student.catalog);
    await page.getByRole('button', { name: 'Entendido' }).click();
    await waitForGlobe(page);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Menú de usuario' }).click();
    await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(APP_PATHS.login);
    await signInAs(page, CLAUDIA_EMAIL, MOCK_PASSWORD);
    await expect(page.getByRole('alert')).toHaveText(/Correo o contraseña incorrectos/);
    await signInAs(page, CLAUDIA_EMAIL, OWN_PASSWORD);

    await expect(page).toHaveURL(APP_PATHS.student.catalog);
    await expect(page.getByRole('dialog', NOTICE)).toHaveCount(0);
  });

  test('«Cerrar sesión» sale sin elegirla, por si no es su cuenta, y al entrar otra vez vuelve a pedirla', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(APP_PATHS.login);

    await signInAs(page, CLAUDIA_EMAIL, MOCK_PASSWORD);

    await expect(page).toHaveURL(new RegExp(`${APP_PATHS.passwordChange}(\\?|$)`));
  });
});

// The administration resets the password of an account that has its session open (step 7.4i5, D-151)
test.describe('restablecer la contraseña con la sesión abierta', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('al volver a la pestaña, la cuenta restablecida va a «Elige tu contraseña»', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto(APP_PATHS.student.catalog);
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();

    // The administration, in another tab, gives her a new password
    const admin = await openSecondTab(page, USERS.admin);
    await openUsers(admin);
    await admin.getByRole('searchbox', { name: 'Buscar por nombre o correo' }).fill('Lucía');
    await admin.getByRole('button', { name: /^Acciones de Lucía/ }).click();
    await admin.getByRole('menuitem', { name: 'Restablecer la contraseña' }).click();
    const dialog = admin.getByRole('dialog', { name: 'Restablecer la contraseña' });
    await dialog.getByLabel('Contraseña nueva', { exact: true }).fill(NEW_PASSWORD);
    await dialog.getByRole('button', { name: 'Guardar la contraseña' }).click();
    await expect(dialog).toHaveCount(0);

    // Nothing happens while she does not look at the tab; back to it, she is asked to choose one
    await expect(page).toHaveURL(APP_PATHS.student.catalog);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page).toHaveURL(new RegExp(`${APP_PATHS.passwordChange}(\\?|$)`));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Elige tu contraseña' }),
    ).toBeVisible();
  });
});
