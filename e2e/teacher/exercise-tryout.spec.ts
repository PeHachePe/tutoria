import { expect, test, type Locator, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { SAMPLE_CODE } from '../../src/app/data/mock/fixtures/activity';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { VIEWPORTS } from '../support/layout';
import { MOCK_DB_KEY, startAs, USERS } from '../support/session';
import { EXERCISES, exerciseUrl } from '../support/teacher';
import { askForHint, hintLevel } from '../support/tutor';
import { editor, results, runButton, runCode, submitButton, writeCode } from '../support/workspace';

/** «Construir una cadena de consulta», Marta's: 3 visible tests and 2 hidden ones. */
const TITLE = 'Construir una cadena de consulta';

/** Its code, half done and solved (activity.ts). */
const CODE = SAMPLE_CODE[10];

/** «Probar como alumno», the button of the form. */
function tryoutButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Probar como alumno' });
}

/** The dialog of the try, named by the title of the exercise. */
function tryout(page: Page): Locator {
  return page.getByRole('dialog');
}

/** Opens the form of the exercise and the try on it, in the tab of the language given. */
async function openTryout(page: Page, language?: string): Promise<void> {
  await page.goto(exerciseUrl(EXERCISES.unstarted));
  await expect(page.getByRole('heading', { level: 1, name: 'Editar el ejercicio' })).toBeVisible();
  if (language) {
    await page.getByRole('tab', { name: new RegExp(`^${language}`) }).click();
  }
  await tryoutButton(page).click();
  await expect(tryout(page)).toBeVisible();
  await expect(editor(page)).toBeVisible();
}

/** How many attempts, interactions and events the simulated database keeps. */
function storedRows(page: Page): Promise<number[]> {
  return page.evaluate((key) => {
    const { tables } = JSON.parse(localStorage.getItem(key) ?? '{"tables":{}}') as {
      tables: Record<string, unknown[] | undefined>;
    };
    return ['attempts', 'interactions', 'events'].map((name) => tables[name]?.length ?? 0);
  }, MOCK_DB_KEY);
}

// «Probar como alumno» (ficha 08, step 4.3e) with the simulated data
test.describe('probar como alumno', () => {
  test.beforeEach(async ({ page }) => {
    await startAs(page, USERS.teacher);
  });

  test(
    'accesibilidad: abierto, con una pista pedida y los resultados de una ejecución, en cada ancho',
    A11Y,
    async ({ page }) => {
      test.slow();
      await openTryout(page);
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `abierto, ${name}`);
      }
      await runCode(page, CODE.partial);
      await askForHint(page);
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `con resultados y una pista, ${name}`);
      }
    },
  );

  test('espera a una función y pruebas válidas', async ({ page }) => {
    await page.goto(APP_PATHS.teacher.newExercise);
    await expect(tryoutButton(page)).toBeDisabled();
    // disabledInteractive keeps it focusable, and its tooltip says why it waits
    await expect(tryoutButton(page)).toHaveAccessibleDescription(
      'Escribe la función y pruebas válidas para probarlo',
    );

    await page.getByRole('textbox', { name: 'Nombre de la función' }).fill('double');
    const test1 = page.getByRole('group', { name: 'Prueba 1', exact: true });
    await test1.getByRole('textbox', { name: 'Argumentos' }).fill('2');
    await test1.getByRole('textbox', { name: 'Resultado esperado' }).fill('4');
    await expect(tryoutButton(page)).toBeEnabled();
  });

  test('se abre en el idioma de la pestaña abierta, con su lang', async ({ page }) => {
    await openTryout(page, 'English');
    const heading = tryout(page).getByRole('heading', { level: 2, name: 'Build a query string' });
    await expect(heading).toHaveAttribute('lang', 'en');
    // The focus starts on it, as on a new screen
    await expect(heading).toBeFocused();
    await expect(tryout(page)).toContainText('Write a function');
    await expect(tryout(page)).toContainText('No se guarda nada');
  });

  test('ejecutar muestra las ocultas sin detalle, y una pista y otra sube de nivel', async ({
    page,
  }) => {
    await openTryout(page);
    await runCode(page, CODE.partial);
    await expect(results(page)).toContainText('Comprobaciones ocultas:');
    // What a hidden test asks and expects is never shown
    await expect(results(page)).not.toContainText('a%C3%B1o');

    await expect(hintLevel(page, 0)).toBeVisible();
    await askForHint(page);
    await expect(hintLevel(page, 1)).toBeVisible();
    await askForHint(page);
    await expect(hintLevel(page, 2)).toBeVisible();
  });

  // A student waits 20 s between hints (7.4n1); the teacher trying the exercise, who knows what it
  // says, never does
  test('las pistas se piden seguidas, sin esperar entre ellas', async ({ page }) => {
    await openTryout(page);
    const hint = page.getByRole('button', { name: /^(Pedir pista|Otra pista)$/ });
    for (const level of [1, 2, 3] as const) {
      await expect(hint).not.toHaveAttribute('aria-disabled', 'true');
      await expect(hint).not.toContainText('· ');
      await askForHint(page);
      await expect(hintLevel(page, level)).toBeVisible();
    }
    await expect(hint).toHaveAccessibleName('Otra pista');
    await expect(hint).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('entregar y «Practicar de nuevo», en memoria y sin guardar nada', async ({ page }) => {
    await openTryout(page);
    const before = await storedRows(page);

    await runCode(page, CODE.solved);
    await expect(results(page)).toContainText('Todas superadas');
    await submitButton(page).click();
    await page
      .getByRole('dialog', { name: '¿Entregar el ejercicio?' })
      .getByRole('button', { name: 'Entregar' })
      .click();
    await expect(tryout(page).getByText(/Entregado el \d/)).toBeVisible();

    // A new attempt in memory, empty, as a student's practice
    await page.getByRole('button', { name: 'Practicar de nuevo' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Código' })).toBeFocused();
    await expect(page.getByText(/^Escribe aquí la función/)).toBeVisible();
    await expect(editor(page)).not.toHaveAttribute('aria-readonly', 'true');
    await expect(submitButton(page)).toBeDisabled();
    expect(await storedRows(page)).toEqual(before);
  });

  test('«Empezar de nuevo» lo vacía y lleva el foco al título', async ({ page }) => {
    await openTryout(page);
    await runCode(page, CODE.partial);
    await askForHint(page);

    await page.getByRole('button', { name: 'Empezar de nuevo' }).click();
    await expect(tryout(page).getByRole('heading', { level: 2, name: TITLE })).toBeFocused();
    await expect(results(page)).toHaveCount(0);
    await expect(hintLevel(page, 0)).toBeVisible();
    await expect(editor(page)).not.toContainText('encodeURIComponent');
  });

  test('cerrar devuelve el foco al botón y el formulario conserva sus cambios; Esc no cierra', async ({
    page,
  }) => {
    await page.goto(exerciseUrl(EXERCISES.unstarted));
    const title = page.getByRole('tabpanel').getByRole('textbox', { name: 'Título', exact: true });
    await title.fill(`${TITLE} (borrador)`);
    await tryoutButton(page).click();
    // The try reads the form as it is, not as it was saved
    await expect(
      tryout(page).getByRole('heading', { level: 2, name: `${TITLE} (borrador)` }),
    ).toBeVisible();

    await writeCode(page, CODE.partial);
    await page.keyboard.press('Escape');
    await expect(tryout(page)).toBeVisible();
    await expect(runButton(page)).toBeVisible();

    await page.getByRole('button', { name: 'Cerrar la vista previa' }).click();
    await expect(tryout(page)).toHaveCount(0);
    await expect(tryoutButton(page)).toBeFocused();
    await expect(title).toHaveValue(`${TITLE} (borrador)`);
    await expect(page.getByText('Hay cambios sin guardar')).toBeVisible();
  });
});
