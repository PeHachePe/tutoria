import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { failNextRequest } from '../support/dev-toolbar';
import { VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';
import {
  ASSIGNMENTS,
  editor,
  exerciseCard,
  INFINITE_LOOP,
  openExercise,
  results,
  runButton,
  runCode,
  solveAndSubmit,
  submitButton,
  SUM_CODE,
  SUM_TITLE,
  writeCode,
} from '../support/workspace';

const PHONE = VIEWPORTS[0];
const DESKTOP = VIEWPORTS[2];
/** A syntax error: the code does not load, and the results only say so, once. */
const BROKEN_CODE = 'function sum(numbers) {\n  return numbers[0] +;\n}\n';
/** The tests of «Suma de los elementos de un vector»: 4 examples and 2 hidden checks. */
const SUM_TESTS = 6;

/** The splitter between the statement and the code. */
function statementSplitter(page: Page) {
  return page.getByRole('separator', { name: 'Tamaño del enunciado' });
}

// Running the tests and submitting (ficha 03, step 1.5) with the simulated data
test.describe('ejecutar y entregar', () => {
  test(
    'accesibilidad: pasa axe con los resultados con fallos en cada ancho',
    A11Y,
    async ({ page }) => {
      test.slow();
      await startAs(page, USERS.student);
      await openExercise(page, ASSIGNMENTS.notStarted);
      await runCode(page, SUM_CODE.partial);
      await expect(results(page)).toContainText(`0 de ${SUM_TESTS} superadas`);
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        if (width === PHONE.width) await page.getByRole('tab', { name: /^Código/ }).click();
        await expect(results(page)).toBeVisible();
        await expectNoAxeViolations(page, `con fallos, ${name}`);
      }
    },
  );

  test(
    'accesibilidad: pasa axe con tiempo agotado, con código que no carga, todo superado, con el diálogo y entregado',
    A11Y,
    async ({ page }) => {
      test.slow();
      await page.setViewportSize(DESKTOP);
      await startAs(page, USERS.student);
      await openExercise(page, ASSIGNMENTS.notStarted);

      await runCode(page, INFINITE_LOOP);
      await expect(results(page)).toContainText('Tiempo agotado');
      await expectNoAxeViolations(page, 'tiempo agotado');

      await runCode(page, BROKEN_CODE);
      await expect(results(page)).toContainText('El código no se ha podido ejecutar');
      await expectNoAxeViolations(page, 'código que no carga');

      await runCode(page, SUM_CODE.solved);
      await expect(results(page)).toContainText(`Todas superadas (${SUM_TESTS} de ${SUM_TESTS})`);
      await expectNoAxeViolations(page, 'todas superadas');

      await submitButton(page).click();
      await expect(page.getByRole('dialog', { name: '¿Entregar el ejercicio?' })).toBeVisible();
      await expectNoAxeViolations(page, 'diálogo de entrega');
      await page.getByRole('dialog').getByRole('button', { name: 'Entregar' }).click();
      await expect(page.getByText(/Entregado el \d/)).toBeVisible();
      await expectNoAxeViolations(page, 'entregado');
    },
  );

  test('resolver el ejercicio y entregarlo: diálogo, foco en la nota, solo lectura y «Entregado» en el catálogo', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await runCode(page, SUM_CODE.solved);
    await expect(page.getByRole('main').getByText('Superado')).toBeVisible();

    await submitButton(page).click();
    const dialog = page.getByRole('dialog', { name: '¿Entregar el ejercicio?' });
    await expect(dialog.getByRole('button', { name: 'Seguir revisando' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Seguir revisando' }).click();
    await expect(dialog).toBeHidden();
    await expect(submitButton(page)).toBeFocused();

    await submitButton(page).click();
    await dialog.getByRole('button', { name: 'Entregar' }).click();
    const note = page.getByText(/Entregado el \d/);
    await expect(note).toBeVisible();
    await expect(page.locator(':focus')).toContainText('Entregado el');
    await expect(editor(page)).toHaveAttribute('aria-readonly', 'true');
    await expect(runButton(page)).toHaveCount(0);

    await page.goto('/alumno');
    await page.getByRole('button', { name: /^Recuperación del tema 2/ }).waitFor();
    await expect(exerciseCard(page, SUM_TITLE).last()).toContainText('Entregado');
  });

  test('un bucle infinito acaba en «Tiempo agotado» y la página sigue respondiendo', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await runCode(page, INFINITE_LOOP);
    await expect(results(page)).toContainText('Tiempo agotado');
    await expect(results(page)).toContainText('No ha llegado a ejecutarse');
    await expect(page.getByRole('main').getByText(/Con fallos/)).toBeVisible();

    const statement = page.getByRole('button', { name: 'Enunciado', exact: true });
    await statement.click();
    await expect(statement).toHaveAttribute('aria-expanded', 'false');
  });

  test('Ctrl + Intro ejecuta desde el editor', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await writeCode(page, SUM_CODE.solved);
    await page.keyboard.press('ControlOrMeta+Enter');
    await expect(results(page)).toContainText('Todas superadas');
    await expect(page.getByText('Todas las pruebas superadas. Ya puedes entregar.')).toBeAttached();
  });

  test('antes de superar, «Entregar» está deshabilitado pero se enfoca y dice por qué', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    const submit = submitButton(page);
    await expect(submit).toBeDisabled();
    await runButton(page).focus();
    await page.keyboard.press('Tab');
    await expect(submit).toBeFocused();
    await expect(submit).toHaveAccessibleDescription(
      'Supera todas las pruebas para poder entregar',
    );
  });

  test('si falla la ejecución, el aviso ofrece «Reintentar» y el código no se pierde', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await writeCode(page, SUM_CODE.solved);
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
    await failNextRequest(page, 'Sin conexión');
    await runButton(page).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('No se han podido ejecutar las pruebas');
    await alert.getByRole('button', { name: 'Reintentar' }).click();
    await expect(results(page)).toContainText('Todas superadas');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('el separador cambia el reparto con el ratón y el teclado, y se recuerda al recargar', async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.submitted);
    const splitter = statementSplitter(page);
    const start = Number(await splitter.getAttribute('aria-valuenow'));

    await splitter.focus();
    await page.keyboard.press('ArrowDown');
    await expect(splitter).not.toHaveAttribute('aria-valuenow', String(start));
    const byKeyboard = Number(await splitter.getAttribute('aria-valuenow'));
    expect(byKeyboard).toBeGreaterThan(start);
    await page.keyboard.press('Home');
    await expect(splitter).toHaveAttribute('aria-valuemin', /.+/);
    await expect(splitter).toHaveAttribute(
      'aria-valuenow',
      (await splitter.getAttribute('aria-valuemin')) ?? '',
    );

    const box = await splitter.boundingBox();
    if (!box) throw new Error('Sin separador.');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 150, { steps: 5 });
    await page.mouse.up();
    const byMouse = Number(await splitter.getAttribute('aria-valuenow'));
    expect(byMouse).toBeGreaterThan(Number(await splitter.getAttribute('aria-valuemin')));

    await page.reload();
    await expect(statementSplitter(page)).toHaveAttribute('aria-valuenow', String(byMouse));
    await statementSplitter(page).dblclick();
    await expect(statementSplitter(page)).toHaveAttribute('aria-valuenow', String(start));
  });

  test('en el móvil, el chip dice las pruebas superadas desde cualquier pestaña', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await page.getByRole('tab', { name: 'Código' }).click();
    await runCode(page, SUM_CODE.partial);
    await page.getByRole('tab', { name: 'Ejercicio' }).click();
    await expect(page.getByRole('main').getByText(`· 0/${SUM_TESTS}`)).toBeVisible();
    await expect(page.getByText(`, 0 de ${SUM_TESTS} pruebas superadas`)).toBeAttached();
  });
});
