import { expect, test, type Page } from '@playwright/test';

import { PUBLIC_DEMO_URL } from '../src/app/core/public-demo';
import { A11Y, expectNoAxeViolations } from './support/axe';
import { failNextRequest, HIDE_DEV_ONLY_CSS, type SimulatedFailure } from './support/dev-toolbar';
import { expectNoPageScroll, VIEWPORTS } from './support/layout';
import { SLOW_LATENCY, startAs, USERS } from './support/session';

/** Test password of every seed user (data/mock/fixtures/users.ts). */
const PASSWORD = 'tutoria';

/** Lucía, the student of the demo accounts (USERS.student). */
const STUDENT_EMAIL = 'lucia.martin@tutoria.test';

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

test.describe('acceso', () => {
  test.beforeEach(async ({ page }) => {
    await startAs(page, null);
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1, name: 'Acceso' })).toBeVisible();
  });

  test('accesibilidad: pasa axe en cada estado de su ficha', A11Y, async ({ page }) => {
    // «Enviando» only disables the button and changes its text: axe exempts disabled controls
    test.slow();
    await expectNoAxeViolations(page, 'inicial');

    // The theme and language menus are the shared ones of the bar: the shells test checks them
    await page.getByRole('button', { name: 'Cuentas de demostración' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectNoAxeViolations(page, 'menú de cuentas de demostración');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);

    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Introduce tu correo')).toBeVisible();
    await expectNoAxeViolations(page, 'errores de los campos');

    await signIn(page, STUDENT_EMAIL, 'otra');
    await expect(page.getByRole('alert')).toHaveText(/Correo o contraseña incorrectos/);
    await expectNoAxeViolations(page, 'error del servidor');

    await page.setViewportSize({ width: 375, height: 667 });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Acceso' })).toBeVisible();
    await expectNoAxeViolations(page, 'móvil');
  });

  for (const [role, email, home] of [
    ['alumna', STUDENT_EMAIL, '/alumno'],
    ['docente', 'marta.ibanez@tutoria.test', '/docente/en-vivo'],
    ['administración', 'admin@tutoria.test', '/admin/usuarios'],
  ] as const) {
    test(`la cuenta de ${role} entra y llega a su inicio`, async ({ page }) => {
      await signIn(page, email, PASSWORD);

      await expect(page).toHaveURL(home);
    });
  }

  test('sin datos no envía y dice qué falta en cada campo', async ({ page }) => {
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page.getByText('Introduce tu correo')).toBeVisible();
    await expect(page.getByText('Introduce tu contraseña')).toBeVisible();
    await expect(page.getByLabel('Correo')).toBeFocused();
  });

  test('una contraseña incorrecta no dice si la cuenta existe; una desactivada, sí (D-041)', async ({
    page,
  }) => {
    await signIn(page, STUDENT_EMAIL, 'otra');
    await expect(page.getByRole('alert')).toHaveText(/Correo o contraseña incorrectos/);

    await page.getByLabel('Correo').fill('raul.medina@tutoria.test');
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      /Tu cuenta está desactivada. Si crees que es un error, habla con tu docente/,
    );
    await expect(page).toHaveURL('/login');
  });

  test('se usa con el teclado: Intro envía el formulario', async ({ page }) => {
    await page.getByLabel('Correo').fill(STUDENT_EMAIL);
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
    await page.getByLabel('Contraseña', { exact: true }).press('Enter');

    await expect(page).toHaveURL('/alumno');
  });

  test('las cuentas de demostración están en un menú y entran con un clic', async ({ page }) => {
    await page.getByRole('button', { name: 'Cuentas de demostración' }).click();
    // One student per class, as their classes study different subjects (2.5c)
    await expect(page.getByRole('menuitem', { name: /Alumna/ })).toHaveCount(2);

    // «Docente», not «Docente sin clases» (7.0b1): the one who has classes
    await page.getByRole('menuitem', { name: /^Docente(?! sin clases)/ }).click();

    await expect(page).toHaveURL('/docente/en-vivo');
  });

  test('la etiqueta «Probar la demo» lleva a la demo pública y va después del formulario', async ({
    page,
  }) => {
    const tag = page.getByRole('link', { name: /Probar la demo/ });
    await expect(tag).toHaveAttribute('href', PUBLIC_DEMO_URL);
    await expect(tag).toContainText('Gratis');
    await expect(tag).toContainText('sin cuenta');

    await page.getByRole('button', { name: 'Entrar' }).focus();
    await page.keyboard.press('Tab');
    await expect(tag).toBeFocused();
  });

  test('cabe en la pantalla sin scroll en móvil, tablet y escritorio', async ({ page }) => {
    // Measured as users see it: the demo accounts and the tag to the demo never come together
    // (the public demo has the accounts and no tag; the real site, the tag and no accounts, 7.4h3),
    // only in this `demo` build, where both would not fit a phone
    await page.addStyleTag({ content: HIDE_DEV_ONLY_CSS });
    for (const { name, width, height } of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await expectNoPageScroll(page, name);
    }
  });

  test('un correo mal escrito no se envía y lo dice bajo el campo', async ({ page }) => {
    await signIn(page, 'lucia.martin', PASSWORD);

    await expect(page.getByText('El correo no es válido')).toBeVisible();
    await expect(page.getByLabel('Correo')).toBeFocused();
    await expect(page).toHaveURL('/login');
  });

  for (const [failure, message] of [
    ['Sin conexión', 'No hay conexión. Comprueba la red e inténtalo de nuevo'],
    ['Demasiadas peticiones', 'Demasiados intentos. Espera un momento e inténtalo de nuevo'],
    ['Error desconocido', 'No se ha podido entrar. Inténtalo de nuevo'],
  ] satisfies [SimulatedFailure, string][]) {
    test(`un fallo «${failure}» lo dice y se puede volver a enviar`, async ({ page }) => {
      await failNextRequest(page, failure);

      await signIn(page, STUDENT_EMAIL, PASSWORD);
      await expect(page.getByRole('alert')).toContainText(message);

      await page.getByRole('button', { name: 'Entrar' }).click();
      await expect(page).toHaveURL('/alumno');
    });
  }

  test('mostrar la contraseña no pierde lo escrito, y los campos ayudan al gestor de contraseñas', async ({
    page,
  }) => {
    const password = page.getByLabel('Contraseña', { exact: true });
    const toggle = page.getByRole('button', { name: 'Mostrar contraseña' });
    await expect(page.getByLabel('Correo')).toHaveAttribute('autocomplete', 'username');
    await expect(password).toHaveAttribute('autocomplete', 'current-password');
    await password.fill(PASSWORD);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(password).toHaveAttribute('type', 'text');
    await expect(password).toHaveValue(PASSWORD);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(password).toHaveAttribute('type', 'password');
  });
});

test('tras entrar, vuelve a la página que se pidió sin sesión', async ({ page }) => {
  await startAs(page, null);
  await page.goto('/docente/historico');
  await expect(page).toHaveURL('/login?redirect=%2Fdocente%2Fhistorico');

  await signIn(page, 'marta.ibanez@tutoria.test', PASSWORD);

  await expect(page).toHaveURL('/docente/historico');
  await expect(page.getByRole('heading', { level: 1, name: 'Histórico' })).toBeFocused();
});

test('mientras entra, el botón dice «Entrando…» y ni él ni las cuentas de demostración se pulsan', async ({
  page,
}) => {
  await startAs(page, null, { latency: SLOW_LATENCY });
  await page.goto('/login');

  await signIn(page, STUDENT_EMAIL, PASSWORD);

  await expect(page.getByRole('button', { name: 'Entrando…' })).toBeDisabled();
  await page.getByRole('button', { name: 'Cuentas de demostración' }).click();
  await expect(page.getByRole('menuitem', { name: /^Administración/ })).toBeDisabled();
  await expect(page).toHaveURL('/alumno', { timeout: 10_000 });
});

test('con la sesión abierta, el acceso lleva a su inicio', async ({ page }) => {
  await startAs(page, USERS.student);

  await page.goto('/login');

  await expect(page).toHaveURL('/alumno');
});

test('si la sesión se cierra en otra pestaña, lo dice y al entrar vuelve donde estaba', async ({
  page,
  context,
}) => {
  await startAs(page, USERS.student);
  await page.goto('/alumno/ajustes');
  await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();

  const otherTab = await context.newPage();
  await otherTab.goto('/alumno');
  await otherTab.getByRole('button', { name: 'Menú de usuario' }).click();
  await otherTab.getByRole('menuitem', { name: 'Cerrar sesión' }).click();

  await expect(page).toHaveURL('/login?redirect=%2Falumno%2Fajustes');
  await expect(page.getByText('Se ha cerrado tu sesión, quizá en otra pestaña')).toBeVisible();
  await signIn(page, STUDENT_EMAIL, PASSWORD);
  await expect(page).toHaveURL('/alumno/ajustes');
});

test('si la sesión caduca, «Volver a entrar» lo dice y vuelve donde estaba', async ({ page }) => {
  await startAs(page, USERS.student);
  await page.goto('/alumno/ajustes');
  await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();

  // The settings live in the browser: the catalog is the next page that asks the data for something
  await failNextRequest(page, 'Sesión caducada');
  await page.getByRole('link', { name: 'Ejercicios' }).click();
  await page.getByRole('button', { name: 'Volver a entrar' }).click();

  await expect(page).toHaveURL('/login?redirect=%2Falumno');
  await expect(page.getByText('Tu sesión ha caducado')).toBeVisible();
  await signIn(page, STUDENT_EMAIL, PASSWORD);
  await expect(page).toHaveURL('/alumno');
  await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeFocused();
});
