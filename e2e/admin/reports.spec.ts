import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { followTour } from '../manual/tour';
import { readPanel, startFromPanel } from '../manual/panel';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { expectTourEnded } from '../support/guide';
import { startAs, switchUser, USERS } from '../support/session';
import { askTutor, tutorToggle } from '../support/tutor';
import { ASSIGNMENTS, openExercise } from '../support/workspace';

const QUESTION = '¿Cómo empiezo?';
const COMMENT = 'Me ha dado una pista que no tiene sentido';

/** «Más opciones» › «Informar de un problema», and the dialog it opens. */
async function openReportDialog(page: Page) {
  await page.getByRole('button', { name: 'Más opciones' }).click();
  await page.getByRole('menuitem', { name: 'Informar de un problema' }).click();
  const dialog = page.getByRole('dialog', { name: 'Informar de un problema' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Lucía asks the tutor of an exercise and reports its answer. */
async function reportFromExercise(page: Page, comment = COMMENT): Promise<void> {
  await openExercise(page, ASSIGNMENTS.notStarted);
  await askTutor(page, QUESTION);
  const dialog = await openReportDialog(page);
  await dialog.getByRole('textbox', { name: '¿Qué ha pasado?' }).fill(comment);
  await dialog.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByText('Informe enviado. ¡Gracias!')).toBeVisible();
}

/** «Informes» in the side menu: its link, with the number of reports to review. */
function reportsLink(page: Page) {
  return page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: /Informes/ });
}

// «Informar de un problema» of the tutor and Informes of the administration (step 7.4k5, D-145)
test.describe('informes del tutor', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await startAs(page, USERS.student);
  });

  test('el alumno informa desde un ejercicio: dice qué se envía y a quién le llega', async ({
    page,
  }) => {
    await openExercise(page, ASSIGNMENTS.notStarted);
    await expect(page.getByRole('button', { name: 'Más opciones' })).toHaveCount(0);
    await askTutor(page, QUESTION);

    const dialog = await openReportDialog(page);
    await expect(dialog).toContainText('El último turno de esta conversación');
    await expect(dialog).toContainText('El ejercicio («Suma de los elementos de un vector»)');
    await expect(dialog).toContainText('Lo leerá la administración');
    await expect(dialog).toContainText('Nadie de tu clase lo verá');
    await expect(dialog.getByText('Esta conversación solo la veías tú')).toHaveCount(0);

    await dialog.getByRole('textbox', { name: '¿Qué ha pasado?' }).fill(COMMENT);
    await dialog.getByRole('button', { name: 'Enviar' }).click();
    await expect(page.getByText('Informe enviado. ¡Gracias!')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('en la conversación general de la mascota avisa de que la administración la leerá', async ({
    page,
  }) => {
    await page.goto(APP_PATHS.student.catalog);
    await tutorToggle(page).click();
    await askTutor(page, '¿Qué me queda por hacer?');

    const dialog = await openReportDialog(page);
    await expect(dialog).toContainText(
      'Esta conversación solo la veías tú. Al enviar el informe, la administración leerá estos turnos.',
    );
    await expect(dialog).toContainText('La página en la que estás.');
    await dialog.getByRole('button', { name: 'Enviar' }).click();
    await expect(page.getByText('Informe enviado. ¡Gracias!')).toBeVisible();
  });

  test('la administración ve el número en el menú y el informe con su conversación, y lo marca como revisado', async ({
    page,
  }) => {
    await reportFromExercise(page);

    await switchUser(page, USERS.admin);
    await page.goto(APP_PATHS.admin.reports);
    await expect(reportsLink(page)).toContainText('1');
    const list = page.getByRole('list', { name: '1 informe' });
    await expect(list).toContainText('Lucía Martín Gómez');
    await expect(list).toContainText('Ejercicio «Suma de los elementos de un vector»');
    await expect(list).toContainText(COMMENT);
    await expect(list).toContainText('Sin revisar');

    await list.getByRole('button', { name: 'Ver el informe de Lucía Martín Gómez' }).click();
    const detail = page.getByRole('dialog');
    await expect(detail.getByRole('heading', { name: 'La conversación' })).toBeVisible();
    await expect(detail).toContainText(`Alumno: ${QUESTION}`);
    await expect(detail).toContainText('Tutor (pista 1 de 3)');
    await expect(detail).toContainText(COMMENT);

    await detail.getByRole('button', { name: 'Marcar como revisado' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Ya están todos revisados')).toBeVisible();
    await expect(reportsLink(page)).not.toContainText('1');

    // Reviewed ones stay in «Revisados» and in «Todos»
    await page.getByRole('combobox', { name: 'Estado' }).click();
    await page.getByRole('option', { name: 'Revisados' }).click();
    await expect(page.getByRole('list', { name: '1 informe' })).toContainText('Lucía Martín Gómez');
  });

  test('sin informes, las dos tareas de Informes salen no disponibles y con un informe se hacen enteras', async ({
    page,
  }) => {
    test.slow();
    await page.goto(APP_PATHS.student.catalog);
    await switchUser(page, USERS.admin);
    await page.goto(APP_PATHS.admin.reports);
    const withoutReports = await readPanel(page);
    for (const id of ['tour-reports', 'review-report']) {
      const task = withoutReports.tasks.find((candidate) => candidate.id === id);
      expect(task?.unavailable, id).toBe(true);
      expect(task?.summary, id).toContain('Cuando un alumno informe de un problema con el tutor');
    }
    await page.keyboard.press('Escape');

    await switchUser(page, USERS.student);
    await reportFromExercise(page);
    await switchUser(page, USERS.admin);
    await page.goto(APP_PATHS.admin.reports);
    await expect(page.getByRole('list', { name: '1 informe' })).toBeVisible();
    await startFromPanel(page, 'tour-reports');
    // «Conocer Informes» goes through the filters, the list and «Ver el informe» (7.4i5)
    expect((await followTour(page)).map(({ title }) => title)).toEqual([
      'Buscar y filtrar',
      'Los informes',
      'Ver el informe',
    ]);
    await expectTourEnded(page);

    await startFromPanel(page, 'review-report');
    expect((await followTour(page)).length).toBeGreaterThan(0);
    await expectTourEnded(page);
  });

  test(
    'accesibilidad: pasa axe con el menú, los dos diálogos del alumno y la lista y el informe de la administración',
    A11Y,
    async ({ page }) => {
      test.slow();
      await openExercise(page, ASSIGNMENTS.notStarted);
      await askTutor(page, QUESTION);
      await page.getByRole('button', { name: 'Más opciones' }).click();
      await expect(page.getByRole('menuitem', { name: 'Informar de un problema' })).toBeVisible();
      await expectNoAxeViolations(page, 'menú «Más opciones» del tutor');
      await page.getByRole('menuitem', { name: 'Informar de un problema' }).click();
      await expectNoAxeViolations(page, 'diálogo de informar desde un ejercicio');
      const dialog = page.getByRole('dialog', { name: 'Informar de un problema' });
      await dialog.getByRole('textbox', { name: '¿Qué ha pasado?' }).fill(COMMENT);
      await dialog.getByRole('button', { name: 'Enviar' }).click();
      await expect(page.getByText('Informe enviado. ¡Gracias!')).toBeVisible();

      await page.goto(APP_PATHS.student.catalog);
      await tutorToggle(page).click();
      await askTutor(page, '¿Qué me queda por hacer?');
      await openReportDialog(page);
      await expectNoAxeViolations(page, 'diálogo de informar desde la mascota');

      await switchUser(page, USERS.admin);
      await page.goto(APP_PATHS.admin.reports);
      await expect(page.getByRole('list', { name: '1 informe' })).toBeVisible();
      await expectNoAxeViolations(page, 'Informes con un informe');
      await page.getByRole('button', { name: /^Ver el informe/ }).click();
      await expect(
        page.getByRole('dialog').getByRole('heading', { name: 'La conversación' }),
      ).toBeVisible();
      await expectNoAxeViolations(page, 'un informe abierto');
    },
  );
});
