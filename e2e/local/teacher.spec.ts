import { expect, test, type Browser, type Page } from '@playwright/test';

import { DAW_RESIT_BLOCK } from '../../src/app/data/mock/fixtures/exercises';
import { fixtureId } from '../../src/app/data/mock/fixtures/fixture-id';
import { LOCAL_STUDENTS, signInLocal, signInTeacherLocal } from '../support/local';
import { expectLiveLoaded, GROUPS, liveUrl } from '../support/teacher';
import { conversation, questionField } from '../support/tutor';
import { ASSIGNMENTS, openExercise, runCode, SUM_CODE } from '../support/workspace';

/** «Recuperación del tema 2» of 1.º DAW A, where `ASSIGNMENTS.notStarted` is. */
const RESIT_BLOCK = fixtureId('block', DAW_RESIT_BLOCK);

/** Wide enough for the table of the students next to the open menu. */
const TABLE_VIEWPORT = { width: 1440, height: 900 } as const;

/** A second browser for the student, with the options of the project (base URL, locale…). */
async function studentPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ ...test.info().project.use });
  return context.newPage();
}

// What the teacher sees live against local Supabase (rows 4.1 and 4.2): Realtime, not the simulator
test.describe('el docente en vivo contra Supabase local', () => {
  test.use({ viewport: TABLE_VIEWPORT });

  test('una ejecución del alumno llega sola al panel', async ({ page, browser }) => {
    test.slow();
    await signInTeacherLocal(page);
    await page.goto(liveUrl(GROUPS.basic, RESIT_BLOCK));
    await expectLiveLoaded(page);
    // The other tests work in this block too: the search keeps her on the first page
    await page.getByRole('searchbox', { name: 'Buscar alumno' }).fill('Alba');
    const row = page.getByRole('row').filter({ hasText: 'Alba Rubio Campos' });
    await expect(row).toContainText('Sin empezar');

    const student = await studentPage(browser);
    await signInLocal(student, LOCAL_STUDENTS.seenLive);
    await openExercise(student, ASSIGNMENTS.notStarted);
    await runCode(student, SUM_CODE.partial);

    await expect(row).toContainText('Con fallos');
    await expect(page.getByText('En directo', { exact: true })).toBeVisible();
    await student.context().close();
  });

  test('una pregunta al tutor desde otro navegador aparece sola en el detalle', async ({
    page,
    browser,
  }) => {
    test.slow();
    const student = await studentPage(browser);
    await signInLocal(student, LOCAL_STUDENTS.askedLive);
    await openExercise(student, ASSIGNMENTS.notStarted);
    await runCode(student, SUM_CODE.partial);

    await signInTeacherLocal(page);
    await page.goto(liveUrl(GROUPS.basic, RESIT_BLOCK));
    await expectLiveLoaded(page);
    await page.getByRole('searchbox', { name: 'Buscar alumno' }).fill('Álex');
    await page
      .getByRole('table')
      .getByRole('link', { name: 'Álex Ruiz Moreno', exact: true })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'Álex Ruiz Moreno' })).toBeVisible();

    const question = '¿Por qué me sale NaN al sumar?';
    const answered = student.waitForResponse('**/functions/v1/tutor');
    await questionField(student).fill(question);
    await questionField(student).press('Enter');
    // The tutor needs the key of the AI provider in supabase/functions/.env, which the CI lacks
    test.skip(
      !(await answered).ok(),
      'El tutor no responde: falta la clave de IA de supabase/functions/.env',
    );
    await expect(conversation(student).locator('time')).toHaveCount(2);

    await expect(page.getByRole('region', { name: 'Línea temporal' })).toContainText(question);
    await student.context().close();
  });
});
