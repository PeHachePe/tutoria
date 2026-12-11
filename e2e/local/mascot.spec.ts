import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { callApi, LOCAL_STUDENTS, signInLocal } from '../support/local';
import { conversation, questionField, tutorToggle } from '../support/tutor';

/** How many rows of the general conversation local Supabase keeps for the user of the page. */
async function generalRows(page: Page): Promise<number> {
  const { body } = await callApi(page, 'rest/v1/general_interaction?select=id');
  return (body as unknown[]).length;
}

// The privacy of the mascot's conversation against local Supabase (row 7.4k2): the function `tutor`
// keeps it in general_interaction, and «Borrar todo» leaves the table without a row of the student.
// It needs the key of the AI provider (supabase/functions/.env), which the CI lacks; the rest of the
// row, with the simulated data, is in e2e/student/mascot-everywhere.spec.ts
test.describe('la conversación de la mascota contra Supabase local', () => {
  test('«Borrar todo» deja general_interaction sin ninguna fila de la alumna', async ({ page }) => {
    test.slow();
    await signInLocal(page, LOCAL_STUDENTS.mascotErase);
    await tutorToggle(page).click();
    const answered = page.waitForResponse('**/functions/v1/tutor');
    await questionField(page).fill('¿Cómo puedo practicar los bucles?');
    await questionField(page).press('Enter');
    test.skip(
      !(await answered).ok(),
      'El tutor no responde: falta la clave de IA de supabase/functions/.env',
    );
    await expect(conversation(page).getByText('El tutor está escribiendo…')).toHaveCount(0);
    await expect.poll(() => generalRows(page)).toBeGreaterThan(0);

    await page.getByRole('button', { name: 'Minimizar el tutor' }).click();
    await page.goto(APP_PATHS.student.settings);
    await page.getByRole('button', { name: 'Borrar la conversación general' }).click();
    await page
      .getByRole('dialog', { name: '¿Borrar toda la conversación general con la mascota?' })
      .getByRole('button', { name: 'Borrar todo' })
      .click();
    await expect(page.getByText('Conversación borrada.')).toBeVisible();

    expect(await generalRows(page)).toBe(0);
  });
});
