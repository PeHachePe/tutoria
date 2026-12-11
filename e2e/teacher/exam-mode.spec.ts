import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { openGroups, openMenuOf } from '../support/groups';
import { openSecondTab, startAs, USERS } from '../support/session';
import { expectLiveLoaded, GROUPS, liveUrl } from '../support/teacher';
import { tutorToggle } from '../support/tutor';
import { ASSIGNMENTS, exercisePath } from '../support/workspace';

/** The notice over the student's pages while the tutor is off (7.4i2). */
const NOTICE = 'Modo examen: tutor apagado.';

/** The pill of the live panel while the exam mode is on, and the notice of the student. */
const PILL = 'Modo examen: tutor apagado';

/** The notice over the student's page, the only status with it (the pages have a silent one). */
function notice(student: Page) {
  return student.getByRole('status').filter({ hasText: NOTICE });
}

/** «Modo examen», the switch of the live panel. */
function examSwitch(page: Page) {
  return page.getByRole('switch', { name: 'Modo examen' });
}

/**
 * The teacher on the live panel of the web group and Lucía on her catalog, in two tabs, with her
 * mascot to be seen. Lucía is in both groups of 1.º DAW A: the exam of one switches off the tutor
 * of all of hers.
 */
async function teacherAndStudent(page: Page): Promise<Page> {
  await startAs(page, USERS.teacher);
  await page.goto(liveUrl(GROUPS.web, 'all'));
  await expectLiveLoaded(page);
  const student = await openSecondTab(page, USERS.student);
  await student.goto(APP_PATHS.student.catalog);
  await expect(tutorToggle(student)).toBeVisible();
  return student;
}

// The exam mode (step 7.4i2) from the teacher's tab to the student's, with no reload between them
test.describe('modo examen', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('el docente lo activa y el alumno se queda sin tutor en el catálogo y en otra asignatura', async ({
    page,
  }) => {
    const student = await teacherAndStudent(page);
    await expect(notice(student)).toHaveCount(0);

    await examSwitch(page).click();
    await expect(page.getByText(PILL)).toBeVisible();
    await expect(
      page.getByText(
        'Modo examen en 1.º DAW A · Desarrollo web en entorno cliente: sus alumnos no tienen tutor ni mascota.',
      ),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toBeVisible();

    // The catalog: the notice says who and why, and the mascot is gone
    await expect(notice(student)).toBeVisible();
    await expect(notice(student)).toContainText(
      'Lo ha activado tu docente de Desarrollo web en entorno cliente.',
    );
    await expect(tutorToggle(student)).toHaveCount(0);

    // An exercise of the other subject: no tutor region and no way to ask
    await student.goto(exercisePath(ASSIGNMENTS.submitted));
    await expect(
      student.getByRole('heading', { level: 1, name: 'Suma de los elementos de un vector' }),
    ).toBeVisible();
    await expect(notice(student)).toBeVisible();
    await expect(student.getByRole('region', { name: 'Tutor' })).toHaveCount(0);
    await expect(student.getByText('Pregúntale al tutor')).toHaveCount(0);
  });

  test('«Deshacer» lo apaga y el alumno recupera la mascota sin recargar', async ({ page }) => {
    const student = await teacherAndStudent(page);
    await examSwitch(page).click();
    await expect(tutorToggle(student)).toHaveCount(0);

    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText(PILL)).toHaveCount(0);
    await expect(examSwitch(page)).not.toBeChecked();
    await expect(notice(student)).toHaveCount(0);
    await expect(tutorToggle(student)).toBeVisible();
  });

  test('en Grupos, «Desactivar el modo examen» lo devuelve todo', async ({ page }) => {
    const student = await teacherAndStudent(page);
    await examSwitch(page).click();
    await expect(notice(student)).toBeVisible();

    await openGroups(page);
    const menu = await openMenuOf(
      page,
      'Acciones de 1.º DAW A · Desarrollo web en entorno cliente',
    );
    await menu.getByRole('menuitem', { name: 'Desactivar el modo examen' }).click();
    await expect(
      page.getByText('Modo examen desactivado en 1.º DAW A · Desarrollo web en entorno cliente'),
    ).toBeVisible();

    await expect(notice(student)).toHaveCount(0);
    await expect(tutorToggle(student)).toBeVisible();
  });

  test(
    'accesibilidad: pasa axe con el aviso del alumno y la píldora del docente',
    A11Y,
    async ({ page }) => {
      test.slow();
      const student = await teacherAndStudent(page);
      await examSwitch(page).click();
      await expect(notice(student)).toBeVisible();
      await expectNoAxeViolations(page, 'En vivo con el modo examen activado');
      await expectNoAxeViolations(student, 'catálogo con el aviso del modo examen');

      await student.goto(exercisePath(ASSIGNMENTS.submitted));
      await expect(notice(student)).toBeVisible();
      await expectNoAxeViolations(student, 'ejercicio con el aviso del modo examen');
    },
  );
});
