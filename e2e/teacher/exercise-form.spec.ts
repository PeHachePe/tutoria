import { expect, test, type Locator, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { expectNoPageScroll, VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';
import { bankUrl, EXERCISES, exerciseUrl } from '../support/teacher';

/** The title of «Construir una cadena de consulta», Marta's and with nobody on it. */
const UNSTARTED_TITLE = 'Construir una cadena de consulta';

/** An exercise written from scratch in the tests that create one. */
const NEW_EXERCISE = {
  title: 'Doble de un número',
  statement: 'Escribe `double(n)`, que devuelve el doble de `n`.',
  topics: 'Expresiones',
  functionName: 'double',
  parameters: 'n',
} as const;

/** «Título y enunciado», with the tabs of the languages. */
function texts(page: Page): Locator {
  return page.getByRole('region', { name: 'Título y enunciado' });
}

/** The tab of a language, by its name («Español», «English»…). */
function languageTab(page: Page, language: string): Locator {
  return texts(page).getByRole('tab', { name: new RegExp(`^${language}`) });
}

/** A field of the open language tab («Título», «Enunciado» or «Contenidos»). */
function textField(page: Page, label: string): Locator {
  return texts(page).getByRole('tabpanel').getByRole('textbox', { name: label, exact: true });
}

/** The fieldset of a test of the list, «Prueba 2». */
function testGroup(page: Page, number: number): Locator {
  return page.getByRole('group', { name: `Prueba ${number}`, exact: true });
}

/** Opens a form and waits for it to be loaded. */
async function openForm(page: Page, url: string, heading: string): Promise<void> {
  await page.goto(url);
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  await expect(textField(page, 'Título')).toBeVisible();
}

/** Fills in every field a new exercise needs, in Spanish, with one visible test. */
async function fillNewExercise(page: Page): Promise<void> {
  await textField(page, 'Título').fill(NEW_EXERCISE.title);
  await textField(page, 'Enunciado').fill(NEW_EXERCISE.statement);
  await textField(page, 'Contenidos').fill(NEW_EXERCISE.topics);
  await page.getByRole('radio', { name: 'Inicial' }).click();
  await page.getByRole('combobox', { name: 'Asignaturas' }).click();
  await page.getByRole('option', { name: 'Programación básica' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Nombre de la función' }).fill(NEW_EXERCISE.functionName);
  await page.getByRole('textbox', { name: 'Parámetros' }).fill(NEW_EXERCISE.parameters);
  await testGroup(page, 1).getByRole('textbox', { name: 'Argumentos' }).fill('2');
  await testGroup(page, 1).getByRole('textbox', { name: 'Resultado esperado' }).fill('4');
}

/** «Crear el ejercicio» or «Guardar los cambios», the button of the floating panel. */
function saveButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Crear el ejercicio|Guardar los cambios)$/ });
}

// The form of an exercise (ficha 08, steps 4.3 and 4.3c) with the simulated data
test.describe('formulario de ejercicio', () => {
  test.beforeEach(async ({ page }) => {
    await startAs(page, USERS.teacher);
  });

  test(
    'accesibilidad: con errores, con cada pestaña de idioma y en solo lectura, en cada ancho',
    A11Y,
    async ({ page }) => {
      test.slow();
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await openForm(page, APP_PATHS.teacher.newExercise, 'Nuevo ejercicio');
        await saveButton(page).click();
        await expect(textField(page, 'Título')).toBeFocused();
        await expectNoAxeViolations(page, `nuevo con errores, ${name}`);
        // 1.8 and 4.3c: the tabs of the languages scroll inside their bar, never the page
        await expectNoPageScroll(page, `nuevo con errores, ${name}`, { vertical: false });

        await openForm(page, exerciseUrl(EXERCISES.unstarted), 'Editar el ejercicio');
        for (const language of ['Español', 'English', 'Català']) {
          await languageTab(page, language).click();
          await expect(languageTab(page, language)).toHaveAttribute('aria-selected', 'true');
          await expectNoAxeViolations(page, `pestaña ${language}, ${name}`);
        }

        await openForm(page, exerciseUrl(EXERCISES.foreign), 'Ejercicio de otro docente');
        await expect(textField(page, 'Título')).toBeDisabled();
        await expectNoAxeViolations(page, `solo lectura, ${name}`);
        await expectNoPageScroll(page, `solo lectura, ${name}`, { vertical: false });
      }
    },
  );

  test(
    'accesibilidad: con «Probar mi solución» abierto y con el aviso del borrador de la IA',
    A11Y,
    async ({ page }) => {
      await openForm(page, exerciseUrl(EXERCISES.unstarted), 'Editar el ejercicio');
      await page.getByRole('button', { name: 'Probar mi solución' }).click();
      const run = page.getByRole('button', { name: 'Ejecutar las pruebas' });
      await run.click();
      await expect(
        page.getByRole('status').filter({ hasText: /pruebas superadas/ }),
      ).toBeAttached();
      await expectNoAxeViolations(page, '«Probar mi solución» con resultados');

      await languageTab(page, 'English').click();
      await page.getByRole('button', { name: 'Volver a traducir con IA' }).click();
      await expect(page.getByText('Borrador de la IA: revísalo antes de guardar.')).toBeVisible();
      await expectNoAxeViolations(page, 'borrador de la IA');
    },
  );

  test('a 375 px, las pestañas de idioma se desplazan con sus flechas', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS[0]);
    await openForm(page, exerciseUrl(EXERCISES.unstarted), 'Editar el ejercicio');
    await expectNoPageScroll(page, 'formulario en el móvil', { vertical: false });
    // Material's arrows are not buttons for assistive technology (they hide them): the keyboard
    // moves through the tabs instead, so they are found by their class
    const after = texts(page).locator('.mat-mdc-tab-header-pagination-after');
    await expect(after).toBeVisible();
    const [spanish, catalan] = [languageTab(page, 'Español'), languageTab(page, 'Català')];
    await expect(spanish).toBeInViewport({ ratio: 1 });
    await expect(catalan).not.toBeInViewport({ ratio: 1 });
    await after.click();
    await expect(spanish).not.toBeInViewport({ ratio: 1 });
    await catalan.click();
    await expect(catalan).toHaveAttribute('aria-selected', 'true');
  });

  test('crear un ejercicio completo y encontrarlo en el banco', async ({ page }) => {
    await openForm(page, APP_PATHS.teacher.newExercise, 'Nuevo ejercicio');
    await fillNewExercise(page);
    await page.getByRole('button', { name: 'Añadir prueba' }).click();
    await testGroup(page, 2).getByRole('textbox', { name: 'Argumentos' }).fill('0');
    await testGroup(page, 2).getByRole('textbox', { name: 'Resultado esperado' }).fill('0');
    await testGroup(page, 2).getByRole('checkbox', { name: 'Oculta' }).check();
    await expect(testGroup(page, 2)).toContainText('El alumno no la ve: solo sabrá si pasa.');

    await saveButton(page).click();
    await expect(page.getByText('Ejercicio creado')).toBeVisible();
    // The new one opens as such, in place of the empty form
    await expect(
      page.getByRole('heading', { level: 1, name: 'Editar el ejercicio' }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/docente\/ejercicios\/[0-9a-f-]{36}$/);

    await page.goto(bankUrl({ search: NEW_EXERCISE.title }));
    const card = page.getByRole('list', { name: 'Ejercicios del banco' }).getByRole('listitem');
    await expect(card).toHaveCount(1);
    await expect(card).toContainText(NEW_EXERCISE.title);
    await expect(card).toContainText('Tuyo');
    await expect(card).toContainText('2 pruebas');
    await expect(card).toContainText('double()');
  });

  test('guardar vacío lleva el foco al título', async ({ page }) => {
    await openForm(page, APP_PATHS.teacher.newExercise, 'Nuevo ejercicio');
    await saveButton(page).click();
    await expect(textField(page, 'Título')).toBeFocused();
    await expect(texts(page)).toContainText('Escribe el título');
    await expect(languageTab(page, 'Español')).toHaveAccessibleName(/con errores/);
  });

  test('una traducción a medias abre su pestaña', async ({ page }) => {
    await openForm(page, APP_PATHS.teacher.newExercise, 'Nuevo ejercicio');
    await fillNewExercise(page);
    await languageTab(page, 'English').click();
    // The field of the new tab, empty, not the one of the tab that is leaving
    await expect(textField(page, 'Título')).toHaveValue('');
    await textField(page, 'Título').fill('Double of a number');
    await languageTab(page, 'Español').click();
    await expect(textField(page, 'Título')).toHaveValue(NEW_EXERCISE.title);

    await saveButton(page).click();
    await expect(languageTab(page, 'English')).toHaveAttribute('aria-selected', 'true');
    await expect(languageTab(page, 'English')).toHaveAccessibleName(/con errores/);
    await expect(textField(page, 'Enunciado')).toBeFocused();
    await expect(page).toHaveURL(APP_PATHS.teacher.newExercise);
  });

  test('añadir y quitar pruebas', async ({ page }) => {
    await openForm(page, APP_PATHS.teacher.newExercise, 'Nuevo ejercicio');
    // The only test is never removed
    await expect(page.getByRole('button', { name: 'Quitar la prueba 1' })).toBeDisabled();
    await page.getByRole('button', { name: 'Añadir prueba' }).click();
    await page.getByRole('button', { name: 'Añadir prueba' }).click();
    await expect(testGroup(page, 3)).toBeVisible();
    await testGroup(page, 3).getByRole('textbox', { name: 'Argumentos' }).fill('7');

    await page.getByRole('button', { name: 'Quitar la prueba 2' }).click();
    await expect(testGroup(page, 3)).toHaveCount(0);
    // The third one is now the second, with what was written in it
    await expect(testGroup(page, 2).getByRole('textbox', { name: 'Argumentos' })).toHaveValue('7');
    await page.getByRole('button', { name: 'Quitar la prueba 2' }).click();
    await expect(page.getByRole('button', { name: 'Quitar la prueba 1' })).toBeDisabled();
  });

  test('salir con cambios pregunta, y cerrar la pestaña avisa', async ({ page }) => {
    await openForm(page, exerciseUrl(EXERCISES.unstarted), 'Editar el ejercicio');
    // Without changes, out at once
    await page.getByRole('link', { name: 'Volver a los ejercicios' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
    await page.goBack();
    await expect(textField(page, 'Título')).toHaveValue(UNSTARTED_TITLE);

    await textField(page, 'Título').fill(`${UNSTARTED_TITLE} (revisado)`);
    await expect(page.getByText('Hay cambios sin guardar')).toBeVisible();
    await page.getByRole('link', { name: 'Volver a los ejercicios' }).click();
    const asked = page.getByRole('dialog', { name: '¿Salir sin guardar?' });
    await expect(asked).toBeVisible();
    await asked.getByRole('button', { name: 'Cancelar' }).click();
    await expect(textField(page, 'Título')).toHaveValue(`${UNSTARTED_TITLE} (revisado)`);

    const warning = page.waitForEvent('dialog');
    await page.close({ runBeforeUnload: true });
    const shown = await warning;
    expect(shown.type()).toBe('beforeunload');
    await shown.dismiss();
  });

  // RF-17 and CU-05, step 4: the thresholds of the proactive tutor are kept with the exercise
  test('los umbrales del tutor proactivo se guardan y siguen al recargar', async ({ page }) => {
    await openForm(page, exerciseUrl(EXERCISES.unstarted), 'Editar el ejercicio');
    const thresholds = page.getByRole('region', { name: 'Umbrales del tutor proactivo' });
    const failures = thresholds.getByRole('slider', { name: 'Fallos seguidos de la misma prueba' });
    const idle = thresholds.getByRole('slider', { name: 'Minutos sin actividad' });
    const failuresBefore = Number(await failures.inputValue());
    const idleBefore = Number(await idle.inputValue());

    await failures.focus();
    await page.keyboard.press('ArrowRight');
    await idle.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(failures).toHaveValue(String(failuresBefore + 1));
    await expect(idle).toHaveValue(String(idleBefore - 1));
    await expect(thresholds).toContainText(`${failuresBefore + 1} fallos`);

    await saveButton(page).click();
    await expect(page.getByText('Cambios guardados')).toBeVisible();
    await page.reload();
    await expect(failures).toHaveValue(String(failuresBefore + 1));
    await expect(idle).toHaveValue(String(idleBefore - 1));
  });
});
