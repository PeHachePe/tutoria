import { expect, test, type Locator, type Page } from '@playwright/test';

import { fixtureId } from '../../src/app/data/mock/fixtures/fixture-id';
import { chooseOption, CLASSES, groupsUrl, openGroups, openMenuOf } from '../support/groups';
import { LOCAL_MASCOT_TEACHER, signInTeacherLocal } from '../support/local';

/** 2.º DAM B · 2026/27, where Javier's «Programación avanzada» has no blocks yet in the seed. */
const SECOND_DAM_CLASS = fixtureId('class', 121);
const DAM_LABEL = '1.º DAM B · 2026/27';
/** The blocks of Javier's two subjects in 1.º DAM B, in the seed. */
const BASIC_BLOCKS = 5;
const ADVANCED_BLOCKS = 4;
/**
 * Javier's «Programación avanzada» of 1.º DAM B this year. The year only shows when the name repeats:
 * once the other test has duplicated the class, in parallel, there is one of 2027/28 too.
 */
const ADVANCED_SOURCE = /^1\.º DAM B · Programación avanzada( · 2026\/27)?$/;

/** Waits until Blocks shows `count` blocks. */
async function expectBlocks(page: Page, count: number): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: 'Bloques' })).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Bloques del grupo' }).getByRole('heading', { level: 2 }),
  ).toHaveCount(count);
}

/** «Ver sus bloques» of a group of the class open in Groups. */
async function openBlocksOf(page: Page, group: string): Promise<void> {
  const menu = await openMenuOf(page, `Acciones de ${group}`);
  await menu.getByRole('menuitem', { name: 'Ver sus bloques' }).click();
}

/** The dialog of «Copiar de otro grupo» in Blocks. */
async function openCopy(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Copiar de otro grupo' }).first().click();
  const dialog = page.getByRole('dialog', { name: /^Copiar bloques en / });
  await expect(dialog).toBeVisible();
  return dialog;
}

// Getting a new school year ready (fichas 08c and 11) against local Supabase: the functions of the
// database that copy a class or the blocks of a group, under its RLS. Javier's classes, so the tests
// of Marta, in parallel, see the same groups as ever
test.describe('preparar un curso nuevo contra Supabase local', () => {
  test.beforeEach(async ({ page }) => {
    await signInTeacherLocal(page, LOCAL_MASCOT_TEACHER);
  });

  test('duplicar 1.º DAM B para el curso que viene, con sus bloques, queda guardado', async ({
    page,
  }) => {
    await openGroups(page, groupsUrl(CLASSES.dam));
    const menu = await openMenuOf(page, `Acciones de ${DAM_LABEL}`);
    await menu.getByRole('menuitem', { name: 'Duplicar…' }).click();
    const dialog = page.getByRole('dialog', { name: `Duplicar ${DAM_LABEL}` });
    await expect(dialog.getByRole('combobox', { name: 'Curso' })).toHaveText('2027/28');
    await expect(dialog.getByRole('checkbox', { name: /^Sus bloques/ })).toBeChecked();
    await dialog.getByRole('button', { name: 'Copiar 2 asignaturas' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Clase duplicada')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Curso' })).toHaveText('2027/28');
    // Without its students: a new year is another class
    await expect(page.getByText('Esta clase aún no tiene alumnos')).toBeVisible();

    // Read again from the database, not from what the page kept
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Curso' })).toHaveText('2027/28');
    await openBlocksOf(page, '1.º DAM B · Programación básica');
    await expectBlocks(page, BASIC_BLOCKS);
  });

  test('copiar los bloques de otro grupo en uno vacío queda guardado', async ({ page }) => {
    await openGroups(page, groupsUrl(SECOND_DAM_CLASS));
    await openBlocksOf(page, '2.º DAM B · Programación avanzada');
    await expect(
      page.getByRole('heading', { level: 2, name: 'Este grupo todavía no tiene bloques' }),
    ).toBeVisible();

    const dialog = await openCopy(page);
    await chooseOption(page, 'Copiar de', ADVANCED_SOURCE);
    await dialog.getByRole('button', { name: 'Copiar los bloques' }).click();
    await expect(dialog).toHaveCount(0);
    await expectBlocks(page, ADVANCED_BLOCKS);

    await page.reload();
    await expectBlocks(page, ADVANCED_BLOCKS);
  });
});
