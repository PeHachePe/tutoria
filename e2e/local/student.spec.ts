import { expect, test } from '@playwright/test';

import {
  acceptDataNotice,
  cutLocalApi,
  fillSignIn,
  LOCAL_STUDENTS,
  signInLocal,
  skipWelcome,
} from '../support/local';
import { tabAndSessionTests } from '../support/tab-and-session-tests';
import {
  ASSIGNMENTS,
  editor,
  exerciseCard,
  openExercise,
  results,
  runCode,
  submitButton,
  SUM_CODE,
  SUM_TITLE,
  writeCode,
} from '../support/workspace';

const REVERSE_TITLE = 'Invertir un vector';

// The smoke test against local Supabase (step 2.2): the only e2e that sees the app and Supabase
// together, from the login to a submission (2.3)
test('Lucía entra con su cuenta de demostración, acepta el aviso, escribe, ejecuta y entrega', async ({
  page,
}) => {
  test.slow();
  await page.goto('/login');
  await page.getByRole('button', { name: 'Cuentas de demostración' }).click();
  await page.getByRole('menuitem', { name: /Alumna.*Lucía/ }).click();
  await acceptDataNotice(page);
  await skipWelcome(page);

  // The notice and the welcome stay seen in the database: a reload shows neither again
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The catalog, with the titles of the blocks (the hints, in the next test: Lucía asked for none)
  await expect(page.getByRole('button', { name: /^Tema 3: Recorridos de vectores/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Recuperación del tema 2/ })).toBeVisible();

  await openExercise(page, ASSIGNMENTS.notStarted);
  await writeCode(page, SUM_CODE.partial);
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
  await page.reload();
  await expect(editor(page)).toContainText('let total;');

  await runCode(page, SUM_CODE.solved);
  await expect(results(page)).toContainText('Todas superadas (6 de 6)');
  await submitButton(page).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Entregar' }).click();
  await expect(page.getByText(/Entregado el \d/)).toBeVisible();
  await expect(editor(page)).toHaveAttribute('aria-readonly', 'true');

  await page.goto('/alumno');
  await page.getByRole('button', { name: /^Recuperación del tema 2/ }).waitFor();
  await expect(exerciseCard(page, SUM_TITLE).last()).toContainText('Entregado');
  await page.getByRole('button', { name: 'Menú de usuario' }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/login/);
});

test('el catálogo cuenta las pistas pedidas al tutor', async ({ page }) => {
  await signInLocal(page, LOCAL_STUDENTS.hints);
  await expect(exerciseCard(page, REVERSE_TITLE)).toContainText('2 pistas pedidas');
});

// Two tabs, the session and the draft (rows 2.2 and 2.5c), the same tests as with the mock data
test.describe('pestañas y sesión contra Supabase local', () => {
  tabAndSessionTests({
    signIn: (page, scenario) => signInLocal(page, LOCAL_STUDENTS[scenario]),
    signInAgain: (page, scenario) => fillSignIn(page, LOCAL_STUDENTS[scenario]),
    cutNetwork: (page) => cutLocalApi(page),
    // What Supabase answers to an expired token: 401, which the app reads as an ended session
    expireSessionOnRun: async (page) => {
      await page.route(
        '**/functions/v1/execute',
        (route) =>
          route.fulfill({
            status: 401,
            contentType: 'application/json',
            body: JSON.stringify({ msg: 'JWT expired' }),
          }),
        { times: 1 },
      );
    },
  });
});
