import { expect, test, type Locator, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { chooseOption, DAW_LABEL, openGroups, openMenuOf } from '../support/groups';
import { startAs, USERS } from '../support/session';
import { blocksUrl, GROUPS } from '../support/teacher';

/** An exercise of «Tema 4» with a due date in the seed, and the date as the button says it. */
const WITH_DUE_DATE = 'Contar vocales en una cadena';
const DUE_DATE = /: (\p{L}{3}) (\d{1,2}) (\p{L}{3}), (\d{2}:\d{2})/u;

/** The blocks of Marta's «Programación básica» in 1.º DAW A this year. */
const BASIC_BLOCKS = 9;

/** That group, as «Copiar de» names it. */
const BASIC_SOURCE = '1.º DAW A · Programación básica · 2026/27';

/** The button of the due date of an exercise in Blocks. */
function dueDate(page: Page, exercise: string): Locator {
  return page.getByRole('button', { name: `Fecha de entrega de «${exercise}»:`, exact: false });
}

/** Day of the week, day, month and time of a due date, from the name of its button. */
async function dueDateParts(page: Page, exercise: string): Promise<string[]> {
  // Its accessible name, as a screen reader says it: the aria snapshot of the button
  const name = await dueDate(page, exercise).first().ariaSnapshot();
  const parts = DUE_DATE.exec(name);
  expect(parts, `fecha de entrega de «${exercise}»: ${name}`).not.toBeNull();
  return parts!.slice(1);
}

/** Waits until Blocks shows its blocks, or its empty state when there are none. */
async function expectBlocks(page: Page, count: number): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: 'Bloques' })).toBeVisible();
  if (count === 0) {
    // The title of the empty state is a heading too (7.1d): not counted as a block
    await expect(
      page.getByRole('heading', { level: 2, name: 'Este grupo todavía no tiene bloques' }),
    ).toBeVisible();
  }
  await expect(
    page.getByRole('list', { name: 'Bloques del grupo' }).getByRole('heading', { level: 2 }),
  ).toHaveCount(count);
}

/** «Copiar de otro grupo» in Blocks, with the group to copy from. */
async function openCopy(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Copiar de otro grupo' }).first().click();
  const dialog = page.getByRole('dialog', { name: /^Copiar bloques en / });
  await expect(dialog).toBeVisible();
  return dialog;
}

// Getting a new school year ready (fichas 08c and 11, step 5.2c) with the simulated data
test.describe('preparar un curso nuevo', () => {
  test.beforeEach(async ({ page }) => {
    await startAs(page, USERS.teacher);
  });

  test('duplicar la clase para el curso que viene mueve sus fechas al mismo día y hora', async ({
    page,
  }) => {
    await page.goto(blocksUrl(GROUPS.basic));
    await expectBlocks(page, BASIC_BLOCKS);
    const [weekday, day, month, time] = await dueDateParts(page, WITH_DUE_DATE);

    await openGroups(page);
    const menu = await openMenuOf(page, `Acciones de ${DAW_LABEL}`);
    await menu.getByRole('menuitem', { name: 'Duplicar…' }).click();
    const dialog = page.getByRole('dialog', { name: `Duplicar ${DAW_LABEL}` });
    await expect(dialog.getByRole('combobox', { name: 'Curso' })).toHaveText('2027/28');
    await dialog.getByRole('checkbox', { name: /^Desarrollo web en entorno cliente/ }).uncheck();
    await expect(dialog.getByRole('checkbox', { name: /^Sus bloques/ })).toBeChecked();
    await expect(dialog.getByRole('checkbox', { name: 'Con sus fechas' })).toBeChecked();
    await expect(dialog).toContainText('pasan a 2027/28, el mismo día de la semana');
    await dialog.getByRole('button', { name: 'Copiar 1 asignatura' }).click();
    await expect(dialog).toHaveCount(0);

    await expect(page.getByText('Clase duplicada')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Curso' })).toHaveText('2027/28');
    // Without its students: a new year is another class
    await expect(page.getByText('Esta clase aún no tiene alumnos')).toBeVisible();
    const groupMenu = await openMenuOf(page, 'Acciones de 1.º DAW A · Programación básica');
    await groupMenu.getByRole('menuitem', { name: 'Ver sus bloques' }).click();
    await expectBlocks(page, BASIC_BLOCKS);
    const [newWeekday, newDay, newMonth, newTime] = await dueDateParts(page, WITH_DUE_DATE);
    expect(newWeekday).toBe(weekday);
    expect(newTime).toBe(time);
    // A year later on the same day of the week: within a few days of the same date
    expect(newMonth).toBe(month);
    expect(Math.abs(Number(newDay) - Number(day))).toBeLessThanOrEqual(3);
    expect(`${newDay} ${newMonth}`).not.toBe(`${day} ${month}`);
  });

  test('copiar los bloques de otro grupo en uno vacío', async ({ page }) => {
    // A class of its own with Programación básica, still without blocks
    await openGroups(page);
    await page.getByRole('button', { name: 'Añadir clase' }).click();
    const classDialog = page.getByRole('dialog', { name: 'Añadir una clase' });
    await classDialog.getByRole('combobox', { name: 'Nombre' }).fill('1.º DAW B');
    await classDialog.getByRole('button', { name: 'Crear y elegir asignaturas' }).click();
    const subjects = page.getByRole('dialog', { name: /^Añadir asignaturas a / });
    await subjects
      .getByRole('list', { name: 'Asignaturas' })
      .getByRole('checkbox', { name: /^Programación básica/ })
      .check();
    await subjects.getByRole('button', { name: 'Añadir (1)' }).click();
    await expect(subjects).toHaveCount(0);
    const menu = await openMenuOf(page, 'Acciones de 1.º DAW B · Programación básica');
    await menu.getByRole('menuitem', { name: 'Ver sus bloques' }).click();
    await expectBlocks(page, 0);

    const dialog = await openCopy(page);
    await chooseOption(page, 'Copiar de', BASIC_SOURCE);
    await expect(dialog.locator('#copy-dates-note')).not.toHaveText(
      'Elige el grupo para ver dónde caen.',
    );
    await dialog.getByRole('button', { name: 'Copiar los bloques' }).click();
    await expect(dialog).toHaveCount(0);
    await expectBlocks(page, BASIC_BLOCKS);
    // The same year: the same dates
    await expect(dueDate(page, WITH_DUE_DATE)).toHaveAccessibleName(/vie 6 nov, 23:59/);
  });

  test(
    'accesibilidad: «Copiar de otro grupo» abierto y con un grupo elegido',
    A11Y,
    async ({ page }) => {
      await page.goto(blocksUrl(GROUPS.web));
      await expect(page.getByRole('heading', { level: 1, name: 'Bloques' })).toBeVisible();
      const dialog = await openCopy(page);
      await expectNoAxeViolations(page, 'copiar de otro grupo');
      await chooseOption(page, 'Copiar de', BASIC_SOURCE);
      await expect(dialog.getByRole('status')).toContainText(/Este grupo ya tiene|^$/);
      await expectNoAxeViolations(page, 'copiar de otro grupo con un grupo elegido');
    },
  );
});
