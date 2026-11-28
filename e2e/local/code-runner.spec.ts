import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { LOCAL_API, LOCAL_STUDENTS, signInLocal } from '../support/local';
import {
  ASSIGNMENTS,
  INFINITE_LOOP,
  openExercise,
  results,
  runButton,
  runCode,
  solveAndSubmit,
  SUM_CODE,
} from '../support/workspace';

/** Runs per minute and student the Edge Function allows (D-042): the next one is refused. */
const RUNS_PER_MINUTE = 10;
/** The sandbox stops the whole run after a second (D-042); this leaves room for the round trip. */
const TIMEOUT_ROUND_TRIP_MS = 5000;

/** The publishable key of local Supabase (environment.local.ts), public by design. */
const PUBLISHABLE_KEY = 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';

/**
 * Calls the Edge Function `execute` as the app would, for the attempt of the signed-in student at
 * an assignment, and returns its HTTP status: what a client that skips the interface gets.
 */
function executeDirectly(page: Page, assignmentId: string, code: string): Promise<number> {
  return page.evaluate(
    async ({ api, key, assignmentId, code }) => {
      const sessionKey = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'));
      const token = (
        JSON.parse(localStorage.getItem(sessionKey ?? '') ?? '{}') as {
          access_token?: string;
        }
      ).access_token;
      const headers = { apikey: key, Authorization: `Bearer ${token}` };
      const attempts = (await (
        await fetch(
          `${api}/rest/v1/attempt?select=id&assignment_id=eq.${assignmentId}&order=number.desc&limit=1`,
          { headers },
        )
      ).json()) as { id: string }[];
      const response = await fetch(`${api}/functions/v1/execute`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId: attempts[0]?.id, code }),
      });
      return response.status;
    },
    { api: LOCAL_API, key: PUBLISHABLE_KEY, assignmentId, code },
  );
}

// The real run of the tests in the Edge Function (step 2.3), against local Supabase
test.describe('ejecución real', () => {
  test(
    'con un error típico, «n de 6 superadas» con NaN tal cual, y pasa axe',
    A11Y,
    async ({ page }) => {
      await signInLocal(page, LOCAL_STUDENTS.typicalMistake);
      await openExercise(page, ASSIGNMENTS.notStarted);
      await runCode(page, SUM_CODE.partial);
      await expect(results(page)).toContainText(/\d de 6 superadas/);
      await expect(results(page)).toContainText(/Obtenido:\s*NaN/);
      await expectNoAxeViolations(page, 'resultados reales');
    },
  );

  test('un bucle infinito acaba en «Tiempo agotado» en un segundo', async ({ page }) => {
    await signInLocal(page, LOCAL_STUDENTS.infiniteLoop);
    await openExercise(page, ASSIGNMENTS.notStarted);
    const started = Date.now();
    await runCode(page, INFINITE_LOOP);
    await expect(results(page)).toContainText('Tiempo agotado');
    expect(Date.now() - started).toBeLessThan(TIMEOUT_ROUND_TRIP_MS);
  });

  test('tras diez ejecuciones en un minuto, la siguiente da el aviso de «muchas veces seguidas»', async ({
    page,
  }) => {
    test.slow();
    await signInLocal(page, LOCAL_STUDENTS.rateLimit);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await runCode(page, SUM_CODE.partial);
    for (let run = 2; run <= RUNS_PER_MINUTE; run++) {
      await runButton(page).click();
      await expect(page.getByRole('button', { name: 'Ejecutar pruebas' })).toBeEnabled();
    }
    await expect(page.getByRole('alert')).toHaveCount(0);
    await runButton(page).click();
    await expect(page.getByRole('alert')).toContainText(
      'Has ejecutado muchas veces seguidas: espera un momento.',
    );
  });

  test('un intento entregado no se ejecuta, ni llamando a la función por fuera', async ({
    page,
  }) => {
    await signInLocal(page, LOCAL_STUDENTS.submitted);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await solveAndSubmit(page);
    await expect(runButton(page)).toHaveCount(0);
    expect(
      await executeDirectly(page, ASSIGNMENTS.notStarted, SUM_CODE.partial),
    ).toBeGreaterThanOrEqual(400);
  });
});
