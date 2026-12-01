import { expect, type Locator, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';

/** The table of the accounts of the centre (ficha 10). */
export function usersTable(page: Page): Locator {
  return page.getByRole('table', { name: 'Cuentas del centro' });
}

/** The row of an account, by its name. */
export function accountRow(page: Page, name: string): Locator {
  return usersTable(page).getByRole('row').filter({ hasText: name });
}

/** Opens Users (or a URL of it with filters) and waits for its accounts. */
export async function openUsers(page: Page, url: string = APP_PATHS.admin.users): Promise<void> {
  await page.goto(url);
  await expect(usersTable(page).getByRole('row').nth(1)).toBeVisible();
}

/** «Cerrar sesión» from the user menu of the bar, back at the login. */
export async function signOut(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Menú de usuario' }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(APP_PATHS.login);
}

/** Fills in the login form as a person would, with the given account. */
export async function signInAs(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}
