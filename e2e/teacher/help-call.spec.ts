import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { openSecondTab, startAs, USERS } from '../support/session';
import { expectLiveLoaded, GROUPS, liveUrl, queue } from '../support/teacher';
import { ASSIGNMENTS, openExercise, solveAndSubmit } from '../support/workspace';

const WIDE = { width: 1440, height: 900 } as const;

/** Lucía, with the exercise of «Recuperación del tema 2» not started yet. */
const STUDENT = 'Lucía';

/** The teacher on the live panel of the group and the student on a new attempt, in two tabs. */
async function teacherAndStudent(page: Page): Promise<Page> {
  await startAs(page, USERS.teacher);
  await page.goto(liveUrl(GROUPS.basic, 'all'));
  await expectLiveLoaded(page);
  const student = await openSecondTab(page, USERS.student);
  await openExercise(student, ASSIGNMENTS.notStarted);
  return student;
}

/** «Llamar al profesor» with a reason, from the menu of the student's workspace. */
async function callTeacher(student: Page, reason: string): Promise<void> {
  await student.getByRole('button', { name: 'Llamar al profesor' }).click();
  await student.getByRole('menuitem', { name: reason }).click();
  await expect(student.getByText('Has llamado al profesor', { exact: true })).toBeVisible();
}

// «Llamar al profesor» (step 7.4h3) from the student's tab to the teacher's live panel
test.describe('llamar al profesor', () => {
  test.use({ viewport: WIDE });

  test('el alumno llama con un motivo y el docente lo ve primero en la cola', async ({ page }) => {
    const student = await teacherAndStudent(page);
    await callTeacher(student, 'No entiendo el enunciado');

    const first = queue(page).getByRole('listitem').first();
    await expect(first).toContainText(STUDENT);
    await expect(first).toContainText('Te ha llamado: no entiende el enunciado');
    // The table says it too, and the panel counts the student among those who need help
    const row = page.getByRole('row').filter({ hasText: STUDENT });
    await expect(row).toContainText('Te ha llamado');
    await expect(page.getByText('Necesitan ayuda: 1.')).toBeVisible();
  });

  test('«Ya no hace falta» lo quita de la cola y el detalle cuenta las dos líneas', async ({
    page,
  }) => {
    const student = await teacherAndStudent(page);
    await callTeacher(student, 'Mi código falla y no sé por qué');
    await expect(queue(page)).toContainText('Te ha llamado: su código falla y no sabe por qué');

    await student.getByRole('button', { name: 'Ya no hace falta' }).click();
    await expect(student.getByRole('button', { name: 'Llamar al profesor' })).toBeVisible();
    await expect(queue(page)).toContainText('Todo en orden');

    await page.getByRole('link', { name: 'Lucía Martín Gómez', exact: true }).click();
    await expect(
      page.getByText('Llamó al profesor · su código falla y no sabe por qué'),
    ).toBeVisible();
    await expect(page.getByText('Ya no necesita al profesor')).toBeVisible();
  });

  test('entregar también lo quita de la cola', async ({ page }) => {
    const student = await teacherAndStudent(page);
    await callTeacher(student, 'Otra cosa');
    await expect(queue(page)).toContainText('Te ha llamado');

    await solveAndSubmit(student);
    await expect(queue(page)).not.toContainText('Te ha llamado');
    await expect(queue(page)).toContainText('Todo en orden');
  });

  test('accesibilidad: pasa axe con el menú de motivos abierto', A11Y, async ({ page }) => {
    const student = await teacherAndStudent(page);
    await student.getByRole('button', { name: 'Llamar al profesor' }).click();
    await expect(student.getByRole('menuitem', { name: 'Otra cosa' })).toBeVisible();
    await expectNoAxeViolations(student, 'menú de motivos de «Llamar al profesor»');
  });
});
