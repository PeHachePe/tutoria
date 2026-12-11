import { expect, test, type Locator, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { MOCK_PASSWORD } from '../../src/app/data/mock/fixtures/users';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { expectNoPageScroll, VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';
import {
  accountRow,
  chooseOwnPassword,
  openUsers,
  signInAs,
  signOut,
  usersTable,
} from '../support/admin';

/** Active accounts of the seed, the default filter of the list. */
const ACTIVE_ACCOUNTS = 59;

/** Rows per page of the list (`USERS_PAGE_SIZE`). */
const PAGE_SIZE = 10;

/** Opens the menu of actions of an account and returns it. */
async function openActions(page: Page, name: string): Promise<Locator> {
  await page.getByRole('button', { name: `Acciones de ${name}` }).click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  return menu;
}

/** Opens «Editar» of an account and returns its dialog. */
async function openEdit(page: Page, name: string): Promise<Locator> {
  const menu = await openActions(page, name);
  await menu.getByRole('menuitem', { name: 'Editar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar la cuenta' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Chooses an option of a select of the filters, clicking its field as a person would. */
async function choose(page: Page, field: string, option: string): Promise<void> {
  await page.getByRole('combobox', { name: field }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/** «59 cuentas», or «5 cuentas de 59» with filters. */
function count(page: Page): Locator {
  return page.getByText(/^\s*(\d+|Ninguna) cuentas?( de \d+)?\s*$/);
}

/**
 * The value of a query parameter of the page. Read with `expect.poll`: the router writes the URL a
 * moment after the click, and a read at once may see the one before (7.4g1).
 */
function param(page: Page, name: string): string | null {
  return new URL(page.url()).searchParams.get(name);
}

// Users of the administration (ficha 10, steps 5.1b and 5.2g) with the simulated data
test.describe('usuarios', () => {
  test.beforeEach(async ({ page }) => {
    await startAs(page, USERS.admin);
  });

  test(
    'accesibilidad: la lista, el menú propio, editar, el alta con errores, la contraseña y sin resultados, en cada ancho',
    A11Y,
    async ({ page }) => {
      test.slow();
      await openUsers(page);
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `con datos, ${name}`);
        // 1.8: no screen of the administration scrolls sideways on a phone; from a tablet up, the
        // table scrolls inside its own zone and the page not at all
        await expectNoPageScroll(page, `con datos, ${name}`, { vertical: width > 375 });

        const menu = await openActions(page, 'Administración TutorIA');
        await expect(menu.getByRole('menuitem', { name: /^Desactivar/ })).toBeDisabled();
        await expectNoAxeViolations(page, `menú de la cuenta propia, ${name}`);
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);

        // Marta is on a later page: the search brings her to the first
        const search = page.getByRole('searchbox', { name: 'Buscar por nombre o correo' });
        await search.fill('Marta');
        const edit = await openEdit(page, 'Marta Ibáñez Soler');
        await expectNoAxeViolations(page, `editar, ${name}`);
        await edit.getByRole('button', { name: 'Cancelar' }).click();
        await expect(edit).toHaveCount(0);

        await page.getByRole('button', { name: 'Nuevo usuario' }).click();
        const create = page.getByRole('dialog', { name: 'Nuevo usuario' });
        await create.getByRole('button', { name: 'Crear la cuenta' }).click();
        await expect(create.getByText('Escribe el nombre')).toBeVisible();
        await expectNoAxeViolations(page, `alta con errores, ${name}`);
        await create.getByRole('button', { name: 'Cancelar' }).click();
        await expect(create).toHaveCount(0);

        const actions = await openActions(page, 'Marta Ibáñez Soler');
        await actions.getByRole('menuitem', { name: 'Restablecer la contraseña' }).click();
        const password = page.getByRole('dialog', { name: 'Restablecer la contraseña' });
        await expect(password).toBeVisible();
        await expectNoAxeViolations(page, `contraseña, ${name}`);
        await password.getByRole('button', { name: 'Cancelar' }).click();
        await expect(password).toHaveCount(0);

        await search.fill('nadie así');
        await expect(page.getByText('Ningún usuario coincide')).toBeVisible();
        await expectNoAxeViolations(page, `sin resultados, ${name}`);
        await expectNoPageScroll(page, `sin resultados, ${name}`, { vertical: width > 375 });
        await page.getByRole('button', { name: 'Quitar los filtros' }).click();
        await expect(count(page)).toHaveText(`${ACTIVE_ACCOUNTS} cuentas`);
      }
    },
  );

  test('el alta con «Generar» crea una cuenta que entra con esa contraseña', async ({ page }) => {
    await openUsers(page);
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo usuario' });
    await dialog.getByRole('textbox', { name: 'Nombre y apellidos' }).fill('Irene Casas Prieto');
    await dialog.getByRole('textbox', { name: 'Correo' }).fill('irene.casas@tutoria.test');
    const field = dialog.getByLabel('Contraseña', { exact: true });
    await expect(field).toHaveAttribute('type', 'password');
    // A generated password is shown, to be read and handed over
    await dialog.getByRole('button', { name: 'Generar' }).click();
    await expect(field).toHaveAttribute('type', 'text');
    await expect(dialog.getByRole('button', { name: 'Ocultar la contraseña' })).toBeVisible();
    const password = await field.inputValue();
    expect(password.length).toBeGreaterThanOrEqual(8);
    await dialog.getByRole('button', { name: 'Crear la cuenta' }).click();

    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByText('Cuenta creada. Entrégale la contraseña en persona: la cambiará al entrar.'),
    ).toBeVisible();
    await expect(count(page)).toHaveText(`${ACTIVE_ACCOUNTS + 1} cuentas`);
    await page.getByRole('searchbox', { name: 'Buscar por nombre o correo' }).fill('irene');
    await expect(accountRow(page, 'Irene Casas Prieto')).toContainText('Alumnado');

    await signOut(page);
    await signInAs(page, 'irene.casas@tutoria.test', password);
    // A new account chooses its own password first (7.4i3)
    await chooseOwnPassword(page, password);
    await expect(page).toHaveURL(APP_PATHS.student.catalog);
  });

  test('el correo repetido con otras mayúsculas se marca sin enviar nada', async ({ page }) => {
    await openUsers(page);
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo usuario' });
    await dialog.getByRole('textbox', { name: 'Nombre y apellidos' }).fill('Lucía Otra');
    await dialog.getByRole('textbox', { name: 'Correo' }).fill('Lucia.Martin@TutorIA.test');
    await dialog.getByLabel('Contraseña', { exact: true }).fill('una-contraseña');
    await dialog.getByRole('button', { name: 'Crear la cuenta' }).click();

    await expect(dialog.getByText('Ese correo ya tiene una cuenta')).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Correo' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(count(page)).toHaveText(`${ACTIVE_ACCOUNTS} cuentas`);
  });

  test('el rol propio y el de quien tiene grupos o matrícula, deshabilitados con su motivo', async ({
    page,
  }) => {
    await openUsers(page);
    for (const [name, reason] of [
      ['Administración TutorIA', /No puedes quitarte tu propio rol/],
      ['Marta Ibáñez Soler', /^Tiene a su cargo .+: reasigna sus grupos/],
      ['Lucía Martín Gómez', /^Tiene matrícula en .+: dale de baja de sus grupos/],
    ] as const) {
      await page.getByRole('searchbox', { name: 'Buscar por nombre o correo' }).fill(name);
      const dialog = await openEdit(page, name);
      const role = dialog.getByRole('combobox', { name: 'Rol' });
      await expect(role).toHaveAttribute('aria-disabled', 'true');
      await expect(role).toHaveAccessibleDescription(reason);
      await expect(dialog.getByText(reason)).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancelar' }).click();
      await expect(dialog).toHaveCount(0);
    }
  });

  test('«Desactivar» de la cuenta propia no hace nada', async ({ page }) => {
    await openUsers(page);
    const menu = await openActions(page, 'Administración TutorIA');
    const disable = menu.getByRole('menuitem', { name: /^Desactivar/ });
    await expect(disable).toContainText('No puedes desactivar tu propia cuenta');
    // Disabled but focusable (disabledInteractive): a click must not fire anything
    await disable.click({ force: true });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(accountRow(page, 'Administración TutorIA')).not.toContainText('Desactivada');
  });

  test('desactivar pregunta antes y la cuenta deja de entrar', async ({ page }) => {
    await openUsers(page);
    const name = 'Adrián López Vidal';
    const menu = await openActions(page, name);
    await menu.getByRole('menuitem', { name: 'Desactivar' }).click();
    const confirm = page.getByRole('dialog', { name: `¿Desactivar la cuenta de ${name}?` });
    await expect(confirm).toContainText('dejará de poder entrar. Su trabajo se conserva');
    await confirm.getByRole('button', { name: 'Desactivar' }).click();

    await expect(page.getByText(`Cuenta de ${name} desactivada`)).toBeVisible();
    // Only the active accounts are shown: it leaves the list
    await expect(accountRow(page, name)).toHaveCount(0);
    await expect(count(page)).toHaveText(`${ACTIVE_ACCOUNTS - 1} cuentas`);

    await signOut(page);
    await signInAs(page, 'adrian.lopez@tutoria.test', MOCK_PASSWORD);
    await expect(page.getByRole('alert')).toHaveText(/Tu cuenta está desactivada/);
    await expect(page).toHaveURL(APP_PATHS.login);
  });

  test('el estado, el rol, la búsqueda, el orden y la página, en la URL', async ({ page }) => {
    await openUsers(page);
    await expect(count(page)).toHaveText(`${ACTIVE_ACCOUNTS} cuentas`);
    await expect(usersTable(page).getByRole('row')).toHaveCount(PAGE_SIZE + 1);

    await choose(page, 'Estado', 'Desactivadas');
    await expect.poll(() => param(page, 'estado')).toBe('desactivadas');
    const disabledRows = usersTable(page).getByRole('row');
    await expect(disabledRows.nth(1)).toContainText('Desactivada');
    await expect(disabledRows.filter({ hasNotText: 'Desactivada' })).toHaveCount(1);
    await choose(page, 'Estado', 'Activas');

    await choose(page, 'Rol', 'Profesorado');
    await expect.poll(() => param(page, 'rol')).toBe('teacher');
    await expect(count(page)).toHaveText(/^\s*3 cuentas de \d+/);

    // The search ignores accents and case, and goes back to the first page
    const search = page.getByRole('searchbox', { name: 'Buscar por nombre o correo' });
    await search.fill('IBANEZ');
    await expect(count(page)).toHaveText(/^\s*1 cuenta de \d+/);
    await expect(accountRow(page, 'Marta Ibáñez Soler')).toBeVisible();
    await expect.poll(() => param(page, 'buscar')).toBe('IBANEZ');
    await search.fill('');
    await choose(page, 'Rol', 'Todos los roles');
    await expect.poll(() => param(page, 'rol')).toBeNull();
    await expect(count(page)).toHaveText(`${ACTIVE_ACCOUNTS} cuentas`);

    // By role, and by name within it: the students first and, the other way, the administration
    const roleHeader = usersTable(page).getByRole('columnheader', { name: 'Rol' });
    const rows = usersTable(page).getByRole('row');
    await roleHeader.getByRole('button').click();
    await expect(roleHeader).toHaveAttribute('aria-sort', 'ascending');
    await expect(rows.nth(1)).toContainText('Adrián López Vidal');
    await expect(rows.nth(1)).toContainText('Alumnado');
    await roleHeader.getByRole('button').click();
    await expect(roleHeader).toHaveAttribute('aria-sort', 'descending');
    await expect(rows.nth(1)).toContainText('Administración TutorIA');
    await expect(rows.nth(2)).toContainText('Profesorado');

    // Changing the page takes the focus back to the table
    await page.getByRole('button', { name: 'Página siguiente' }).click();
    await expect.poll(() => param(page, 'pagina')).toBe('2');
    await expect(page.locator('[tabindex="-1"]:focus')).toHaveCount(1);
    await page.reload();
    await expect(page.getByText(`11 – 20 de ${ACTIVE_ACCOUNTS}`)).toBeVisible();
  });
});
