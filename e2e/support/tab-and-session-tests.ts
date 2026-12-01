import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from './axe';
import {
  ASSIGNMENTS,
  editor,
  exercisePath,
  openExercise,
  runButton,
  SUM_CODE,
  writeCode,
} from './workspace';

/** The scenarios of this file, each with a student of its own against local Supabase. */
export type Scenario = 'twoTabs' | 'twoTabsAxe' | 'signOutElsewhere' | 'draft' | 'expired';

/**
 * How each version of the data does what the scenarios need: the simulated data from the dev
 * toolbar, local Supabase from the network of the browser.
 */
export interface DataVersion {
  /** Signs the student of the scenario in, with the notice on the data already seen. */
  signIn(page: Page, scenario: Scenario): Promise<void>;
  /** Fills in the login with the same student, after the session ended. */
  signInAgain(page: Page, scenario: Scenario): Promise<void>;
  /** Makes the next saves fail as without network; returns what brings the network back. */
  cutNetwork(page: Page): Promise<() => Promise<void>>;
  /** Makes the next run of the tests fail as with an expired session. */
  expireSessionOnRun(page: Page): Promise<void>;
}

const EXERCISE = ASSIGNMENTS.notStarted;
const ELSEWHERE = /Este ejercicio está abierto en otra pestaña/;
const DRAFT = 'Hemos recuperado el código que no llegó a guardarse. Ya se está guardando.';

/** Opens the exercise of the scenarios in another tab of the same browser, which shares the session. */
async function openInAnotherTab(context: BrowserContext): Promise<Page> {
  const other = await context.newPage();
  await openExercise(other, EXERCISE);
  return other;
}

/**
 * The tests of ficha 03 that must pass with both versions of the data (rows 2.2 and 2.5c of
 * E2E-PENDIENTES): two tabs on one exercise, the session ended or expired, and the draft that
 * survives a lost connection.
 */
export function tabAndSessionTests(data: DataVersion): void {
  test('el mismo ejercicio en dos pestañas deja la primera en solo lectura y «Seguir aquí» la recupera', async ({
    page,
    context,
  }) => {
    await data.signIn(page, 'twoTabs');
    await openExercise(page, EXERCISE);
    await expect(editor(page)).toBeVisible();
    const other = await openInAnotherTab(context);
    await expect(editor(other)).toBeVisible();

    await expect(page.getByRole('status').filter({ hasText: ELSEWHERE })).toBeVisible();
    await expect(editor(page)).toHaveAttribute('aria-readonly', 'true');
    await page.getByRole('button', { name: 'Seguir aquí' }).click();
    await expect(page.getByText(ELSEWHERE)).toHaveCount(0);
    await expect(editor(page)).not.toHaveAttribute('aria-readonly', 'true');
    await expect(other.getByText(ELSEWHERE)).toBeVisible();
  });

  test(
    'accesibilidad: pasa axe con el aviso de la otra pestaña',
    A11Y,
    async ({ page, context }) => {
      await data.signIn(page, 'twoTabsAxe');
      await openExercise(page, EXERCISE);
      await expect(editor(page)).toBeVisible();
      await openInAnotherTab(context);
      await expect(page.getByText(ELSEWHERE)).toBeVisible();
      await page.bringToFront();
      await expectNoAxeViolations(page, 'abierto en otra pestaña');
    },
  );

  test('cerrar sesión en otra pestaña lleva esta al acceso y, al entrar, vuelve al ejercicio', async ({
    page,
    context,
  }) => {
    await data.signIn(page, 'signOutElsewhere');
    await openExercise(page, EXERCISE);
    const other = await context.newPage();
    await other.goto('/alumno');
    await other.getByRole('button', { name: 'Menú de usuario' }).click();
    await other.getByRole('menuitem', { name: 'Cerrar sesión' }).click();

    await expect(page).toHaveURL(/\/login\?redirect=/);
    await expect(page.getByText('Se ha cerrado tu sesión, quizá en otra pestaña')).toBeVisible();
    await data.signInAgain(page, 'signOutElsewhere');
    await expect(page).toHaveURL(exercisePath(EXERCISE));
  });

  test(
    'sin red, el código escrito vuelve tras recargar con el aviso del borrador, y pasa axe',
    A11Y,
    async ({ page }) => {
      await data.signIn(page, 'draft');
      await openExercise(page, EXERCISE);
      await expect(editor(page)).toBeVisible();
      const restore = await data.cutNetwork(page);
      await writeCode(page, SUM_CODE.partial);
      await expect(page.getByRole('alert')).toContainText('No se ha guardado');
      await restore();

      await page.reload();
      await expect(page.getByText(DRAFT)).toBeVisible();
      await expect(editor(page)).toContainText('let total;');
      await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
      await expectNoAxeViolations(page, 'borrador recuperado');
    },
  );

  test('con la sesión caducada, el fallo al ejecutar ofrece «Volver a entrar» en lugar de «Reintentar»', async ({
    page,
  }) => {
    await data.signIn(page, 'expired');
    await openExercise(page, EXERCISE);
    await writeCode(page, SUM_CODE.solved);
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
    await data.expireSessionOnRun(page);
    await runButton(page).click();
    const alert = page.getByRole('alert');
    await expect(alert.getByRole('button', { name: 'Volver a entrar' })).toBeVisible();
    await expect(alert.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
  });
}
