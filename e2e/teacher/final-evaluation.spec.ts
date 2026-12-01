import { expect, test, type Locator, type Page } from '@playwright/test';

import { fixtureId } from '../../src/app/data/mock/fixtures/fixture-id';
import { accountRow, openUsers } from '../support/admin';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { confirmEnroll, groupsUrl, openEnroll, openGroups, openMenuOf } from '../support/groups';
import { VIEWPORTS } from '../support/layout';
import { startAs, switchUser, USERS } from '../support/session';

/** 1.º DAW A of 2025/26, closed, with its final evaluation still to do (5.2g). */
const LAST_YEAR_DAW = fixtureId('class', 118);
const LAST_YEAR_STUDENTS = 8;

/**
 * 2.º DAW A of this year, the last class of its students: who graduates there leaves the school,
 * while who goes on from 1.º DAW A of 2025/26 is already in it.
 */
const SECOND_DAW = fixtureId('class', 119);
const SECOND_DAW_LABEL = '2.º DAW A · 2026/27';

/** The student who graduates in the tests, and another of that class. */
const GRADUATE = 'Adrián Lozano Calvo';
const CLASSMATE = 'Ainhoa Duran Pascual';

/** Accounts of the seed left to disable after the final evaluation of the year before. */
const FINISHED_IN_SEED = 4;

/** The tag of a student's final evaluation, which opens its menu. */
function outcome(page: Page, name: string): Locator {
  return page.getByRole('button', { name: new RegExp(`^Evaluación final de ${name}: `) });
}

/** Sets a student's final evaluation from the menu of its tag, showing the column if hidden. */
async function evaluate(page: Page, name: string, value: string): Promise<void> {
  const show = page.getByRole('button', { name: 'Evaluación final', exact: true });
  if (await show.isVisible()) await show.click();
  await outcome(page, name).click();
  await page.getByRole('menuitemradio', { name: value }).click();
  await expect(outcome(page, name)).toHaveAccessibleName(`Evaluación final de ${name}: ${value}`);
}

/** The summary of the final evaluation over the table. */
function summary(page: Page): Locator {
  return page.getByRole('toolbar', { name: 'Evaluación final' }).getByRole('paragraph').first();
}

/** A class of 2027/28 with Programación básica, for the enrollment of the next year. */
async function addNextYearClass(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Añadir clase' }).click();
  const dialog = page.getByRole('dialog', { name: 'Añadir una clase' });
  await dialog.getByRole('combobox', { name: 'Nombre' }).fill(name);
  await dialog.getByRole('radio', { name: /^El que viene/ }).check();
  await dialog.getByRole('button', { name: /elegir asignaturas$/ }).click();
  const subjects = page.getByRole('dialog', { name: /^Añadir asignaturas a / });
  await subjects
    .getByRole('list', { name: 'Asignaturas' })
    .getByRole('checkbox', { name: /^Programación básica/ })
    .check();
  await subjects.getByRole('button', { name: 'Añadir (1)' }).click();
  await expect(subjects).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Curso' })).toHaveText('2027/28');
}

// The final evaluation (fichas 10 and 11, step 5.2g) with the simulated data
test.describe('evaluación final', () => {
  test(
    'accesibilidad: la columna y su menú, la matrícula con secciones y avisos, desactivar y la trayectoria',
    A11Y,
    async ({ page }) => {
      test.slow();
      await startAs(page, USERS.teacher);
      await openGroups(page, groupsUrl(SECOND_DAW));
      await evaluate(page, GRADUATE, 'Titula');
      await addNextYearClass(page, '1.º DAW A');

      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await page.goto(groupsUrl(SECOND_DAW));
        // Shown by itself once somebody is evaluated
        await expect(outcome(page, CLASSMATE)).toBeVisible();
        await expectNoAxeViolations(page, `columna de evaluación, ${name}`);
        await outcome(page, CLASSMATE).click();
        await expect(page.getByRole('menu')).toBeVisible();
        await expectNoAxeViolations(page, `menú de la evaluación, ${name}`);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu')).toHaveCount(0);

        await page.getByRole('combobox', { name: 'Curso' }).click();
        await page.getByRole('option', { name: '2027/28' }).click();
        const dialog = await openEnroll(page);
        await expect(dialog.getByRole('tab', { name: 'Sin clase en 2027/28' })).toBeVisible();
        await expectNoAxeViolations(page, `matrícula por secciones, ${name}`);
        await dialog.getByRole('tab', { name: 'Buscar' }).click();
        await dialog
          .getByRole('searchbox', { name: 'Buscar alumnos por nombre o correo' })
          .fill('adrian');
        await expect(dialog.getByText(`Titula · ${SECOND_DAW_LABEL}`)).toBeVisible();
        await expectNoAxeViolations(page, `matrícula con un aviso, ${name}`);
        await dialog.getByRole('button', { name: 'Cancelar' }).click();
        await expect(dialog).toHaveCount(0);
      }

      await switchUser(page, USERS.admin);
      await openUsers(page);
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await page.getByRole('button', { name: 'Revisar y desactivar…' }).click();
        const finished = page.getByRole('dialog', { name: 'Cuentas de quien ya terminó' });
        await expect(finished).toBeVisible();
        await expectNoAxeViolations(page, `desactivar a quien terminó, ${name}`);
        await finished.getByRole('button', { name: 'Cancelar' }).click();
        await expect(finished).toHaveCount(0);

        await page.getByRole('searchbox', { name: 'Buscar por nombre o correo' }).fill(GRADUATE);
        const menu = await openMenuOf(page, `Acciones de ${GRADUATE}`);
        await menu.getByRole('menuitem', { name: 'Ver su trayectoria' }).click();
        const trajectory = page.getByRole('dialog', { name: `Trayectoria de ${GRADUATE}` });
        await expect(trajectory).toBeVisible();
        await expectNoAxeViolations(page, `trayectoria, ${name}`);
        await page.keyboard.press('Escape');
        await expect(trajectory).toHaveCount(0);
        await page.getByRole('searchbox', { name: 'Buscar por nombre o correo' }).fill('');
      }
    },
  );

  test('una alumna titula y el resto promociona de una vez, con «Deshacer»', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await openGroups(page, groupsUrl(LAST_YEAR_DAW));
    await expect(page.getByText(/^El curso 2025\/26 ya terminó/)).toBeVisible();
    await expect(summary(page)).toHaveText(`Evaluación final: 0 de ${LAST_YEAR_STUDENTS}`);

    await evaluate(page, GRADUATE, 'Titula');
    await expect(summary(page)).toContainText(`1 de ${LAST_YEAR_STUDENTS}`);
    const rest = LAST_YEAR_STUDENTS - 1;
    await page.getByRole('button', { name: `Promocionan los ${rest} sin evaluar` }).click();
    await expect(page.getByText(`${rest} promocionan`).first()).toBeVisible();
    await expect(summary(page)).toContainText(`${LAST_YEAR_STUDENTS} de ${LAST_YEAR_STUDENTS}`);
    await expect(outcome(page, CLASSMATE)).toHaveAccessibleName(/: Promociona$/);
    await expect(outcome(page, GRADUATE)).toHaveAccessibleName(/: Titula$/);

    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(summary(page)).toContainText(`1 de ${LAST_YEAR_STUDENTS}`);
    await expect(outcome(page, CLASSMATE)).toHaveAccessibleName(/: Sin evaluar$/);
    await expect(outcome(page, GRADUATE)).toHaveAccessibleName(/: Titula$/);
  });

  test('en el curso siguiente, la titulada no se cuela y nadie está en dos clases', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await openGroups(page, groupsUrl(SECOND_DAW));
    await evaluate(page, GRADUATE, 'Titula');

    // Ainhoa goes to another class of 2027/28 first
    await addNextYearClass(page, '1.º DAM B');
    let dialog = await openEnroll(page);
    await dialog.getByRole('tab', { name: 'Buscar' }).click();
    await dialog
      .getByRole('searchbox', { name: 'Buscar alumnos por nombre o correo' })
      .fill('ainhoa duran p');
    await dialog.getByRole('checkbox', { name: new RegExp(`^${CLASSMATE}`) }).check();
    await confirmEnroll(dialog, 1);

    await addNextYearClass(page, '1.º DAW A');
    dialog = await openEnroll(page);
    const candidates = dialog.getByRole('tabpanel', { name: 'Sin clase en 2027/28' });
    await expect(
      candidates.getByRole('checkbox', { name: /^Promocionan de|^Sin evaluar en/ }).first(),
    ).toBeVisible();
    await expect(
      candidates.getByRole('checkbox', { name: new RegExp(`^${GRADUATE}`) }),
    ).toHaveCount(0);
    await expect(
      candidates.getByRole('checkbox', { name: new RegExp(`^${CLASSMATE}`) }),
    ).toHaveCount(0);

    await dialog.getByRole('tab', { name: 'Buscar' }).click();
    const search = dialog.getByRole('searchbox', { name: 'Buscar alumnos por nombre o correo' });
    await search.fill('adrian lozano calvo');
    const graduate = dialog.getByRole('checkbox', { name: new RegExp(`^${GRADUATE}`) });
    await expect(graduate).toBeEnabled();
    await expect(dialog.getByText(`Titula · ${SECOND_DAW_LABEL}`)).toBeVisible();
    await search.fill('ainhoa duran p');
    const elsewhere = dialog.getByRole('checkbox', { name: new RegExp(`^${CLASSMATE}`) });
    await expect(elsewhere).toBeDisabled();
    await expect(dialog.getByText('Ya está en 1.º DAM B · 2027/28')).toBeVisible();

    await dialog.getByRole('tab', { name: 'De otra clase' }).click();
    await dialog.getByRole('button', { name: `Añadir los de ${SECOND_DAW_LABEL}` }).click();
    await expect(dialog.getByText('No se añaden:')).toBeVisible();
    await expect(
      dialog.getByRole('listitem').filter({ hasText: `${GRADUATE} · Titula` }),
    ).toBeVisible();
    await expect(
      dialog.getByRole('listitem').filter({ hasText: `${CLASSMATE} · Ya está en 1.º DAM B` }),
    ).toBeVisible();
    await confirmEnroll(dialog, LAST_YEAR_STUDENTS - 2);
  });

  test('la administración ve el aviso, desactiva su cuenta, la filtra y abre su trayectoria', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await openGroups(page, groupsUrl(SECOND_DAW));
    await evaluate(page, GRADUATE, 'Titula');

    await switchUser(page, USERS.admin);
    await openUsers(page);
    const finishedNow = FINISHED_IN_SEED + 1;
    await expect(
      page.getByText(`${finishedNow} alumnos titulados o de baja siguen con la cuenta activa.`),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Revisar y desactivar…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Cuentas de quien ya terminó' });
    const graduate = dialog.getByRole('checkbox', { name: new RegExp(`^${GRADUATE}`) });
    await expect(graduate).toBeChecked();
    // Only her: the others stay for another day
    const others = dialog
      .getByRole('listitem')
      .filter({ hasNotText: GRADUATE })
      .getByRole('checkbox');
    await expect(others).toHaveCount(FINISHED_IN_SEED);
    for (const box of await others.all()) await box.uncheck();
    await dialog.getByRole('button', { name: 'Desactivar 1' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('1 cuenta desactivada')).toBeVisible();
    await expect(
      page.getByText(
        `${FINISHED_IN_SEED} alumnos titulados o de baja siguen con la cuenta activa.`,
      ),
    ).toBeVisible();

    await page.getByRole('combobox', { name: 'Situación del alumnado' }).click();
    await page.getByRole('option', { name: 'Titulados o de baja' }).click();
    await page.getByRole('combobox', { name: 'Estado' }).click();
    await page.getByRole('option', { name: 'Todas' }).click();
    const row = accountRow(page, GRADUATE);
    await expect(row).toContainText('Desactivada');
    // The line of who is left to disable goes with the account: it is done
    await expect(row).not.toContainText('Titula ·');

    const menu = await openMenuOf(page, `Acciones de ${GRADUATE}`);
    await menu.getByRole('menuitem', { name: 'Ver su trayectoria' }).click();
    const trajectory = page.getByRole('dialog', { name: `Trayectoria de ${GRADUATE}` });
    // Year by year, the latest first
    await expect(trajectory).toContainText(/2\.º DAW A.*2026\/27.*Titula.*1\.º DAW A.*2025\/26/s);
  });
});
