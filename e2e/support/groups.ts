import { expect, type Locator, type Page } from '@playwright/test';

import { APP_PATHS, TEACHER_PARAMS } from '../../src/app/core/app-paths';
import { DAM_CLASS_ID, DAW_CLASS_ID } from '../../src/app/data/mock/fixtures/users';

/** The classes of this year in the seed (ficha 11). */
export const CLASSES = {
  /** 1.º DAW A · 2026/27: Marta's two subjects and Javier's «Desdoble inglés», 24 students. */
  daw: DAW_CLASS_ID,
  /** 1.º DAM B · 2026/27: Javier's. */
  dam: DAM_CLASS_ID,
} as const;

/** Its label, as the menus and dialogs name it. */
export const DAW_LABEL = '1.º DAW A · 2026/27';

/** Groups and enrollment, with a class chosen or the one it opens with. */
export function groupsUrl(classId?: string): string {
  return classId
    ? `${APP_PATHS.teacher.groups}?${TEACHER_PARAMS.class}=${classId}`
    : APP_PATHS.teacher.groups;
}

/** The table of the students of the class chosen, a column per group. */
export function rosterTable(page: Page): Locator {
  return page.getByRole('table', { name: /^Alumnado de .+ y sus asignaturas$/ });
}

/** The row of a student in that table. */
export function studentRow(page: Page, name: string): Locator {
  return rosterTable(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name, exact: true }) });
}

/** The box that says whether a student is in a group, by the group's full name. */
export function enrollmentBox(page: Page, student: string, group: string): Locator {
  return rosterTable(page).getByRole('checkbox', { name: `${student} está en ${group}` });
}

/** Opens Groups and waits for the students of its class. */
export async function openGroups(page: Page, url = groupsUrl()): Promise<void> {
  await page.goto(url);
  await expect(page.getByRole('heading', { level: 1, name: 'Grupos y matrícula' })).toBeVisible();
  await expect(rosterTable(page).getByRole('rowheader').first()).toBeVisible();
}

/** Opens a menu by the name of its button and returns it. */
export async function openMenuOf(page: Page, button: string): Promise<Locator> {
  await page.getByRole('button', { name: button, exact: true }).click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  return menu;
}

/**
 * Opens «Matricular en la clase» or, with the menu of a group («Acciones de 1.º DAW A · …»), its
 * «Matricular solo aquí…», and returns the dialog.
 */
export async function openEnroll(page: Page, groupMenu?: string): Promise<Locator> {
  if (groupMenu) {
    const menu = await openMenuOf(page, groupMenu);
    await menu.getByRole('menuitem', { name: 'Matricular solo aquí…' }).click();
  } else {
    await page.getByRole('button', { name: 'Matricular en la clase' }).click();
  }
  const dialog = page.getByRole('dialog', { name: /^Matricular en / });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** «Buscar» in the dialog of enrollment: searches a student and chooses them. */
export async function searchAndChoose(dialog: Locator, text: string, name: string): Promise<void> {
  await dialog.getByRole('tab', { name: 'Buscar' }).click();
  await dialog.getByRole('searchbox', { name: 'Buscar alumnos por nombre o correo' }).fill(text);
  await dialog.getByRole('checkbox', { name: new RegExp(`^${name}`) }).check();
}

/** «Matricular (n)», and the wait until the dialog closes. */
export async function confirmEnroll(dialog: Locator, count: number): Promise<void> {
  await dialog.getByRole('button', { name: `Matricular (${count})` }).click();
  await expect(dialog).toHaveCount(0);
}

/** Chooses an option of a select of the page, by the select's name. */
export async function chooseOption(page: Page, select: string, option: string | RegExp) {
  await page.getByRole('combobox', { name: select, exact: true }).click();
  await page.getByRole('option', { name: option }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}
