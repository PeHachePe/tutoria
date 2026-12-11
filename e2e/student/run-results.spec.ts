import { expect, test } from '@playwright/test';

import { startAs, USERS } from '../support/session';
import { conversation } from '../support/tutor';
import {
  ASSIGNMENTS,
  errorLines,
  openExercise,
  results,
  runCode,
  SUM_CODE,
} from '../support/workspace';

/** The tests of «Suma de los elementos de un vector»: 4 examples and 2 hidden checks. */
const SUM_TESTS = 6;
const VISIBLE_EXAMPLES = 4;

/** Does not load: the engine names the second line. */
const BROKEN_AT_LINE_2 = 'function sum(numbers) {\n  let total = ;\n  return total;\n}\n';
/** Loads, and every example throws on its second line. */
const THROWS_AT_LINE_2 = 'function sum(numbers) {\n  return numbers.missing.length;\n}\n';
/** Writes to the console when it loads and in each call. */
const WITH_CONSOLE =
  "console.log('cargado');\nfunction sum(numbers) {\n  console.log('sumo');\n  return numbers.reduce((total, n) => total + n, 0);\n}\n";

// What the results of a run say and mark (ficha 03, steps 7.4b, 7.4h1 and 7.4n4) with the simulated data
test.describe('resultados de la ejecución', () => {
  test.beforeEach(async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
  });

  test('tras recargar, bajo los botones sigue el resumen de la última ejecución y el chip, su contador', async ({
    page,
  }) => {
    await runCode(page, SUM_CODE.partial);
    await expect(results(page)).toContainText(`0 de ${SUM_TESTS} superadas`);

    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: /Suma de los elementos/ }),
    ).toBeVisible();
    // The results are of the visit that ran them; the line says where the attempt stands
    await expect(results(page)).toHaveCount(0);
    await expect(
      page.getByText(`En la última ejecución superaste 0 de ${SUM_TESTS} pruebas`),
    ).toBeVisible();
    await expect(page.getByRole('main').getByText(`· 0/${SUM_TESTS}`)).toBeVisible();
  });

  test('el código que no carga marca su línea en el editor, la dice en los resultados y se la pregunta al tutor', async ({
    page,
  }) => {
    await runCode(page, BROKEN_AT_LINE_2);
    await expect(results(page)).toContainText('El código tiene un error');
    await expect(results(page)).toContainText('SyntaxError');
    await expect(results(page)).toContainText('· línea 2');
    await expect(errorLines(page)).toHaveCount(1);
    await expect(errorLines(page)).toContainText('let total = ;');

    await results(page)
      .getByRole('button', { name: 'Pregúntale al tutor por qué no se ejecuta el código' })
      .click();
    await expect(conversation(page)).toContainText('¿Qué falla en la línea 2?');
    await expect(conversation(page)).toContainText('El código no se ejecuta: «SyntaxError');
    await expect(conversation(page).getByText('El tutor está escribiendo…')).toHaveCount(0);
  });

  test('un ejemplo que lanza un error marca su línea y su atajo la nombra en la pregunta', async ({
    page,
  }) => {
    await runCode(page, THROWS_AT_LINE_2);
    const failing = results(page).getByRole('listitem').first();
    await expect(failing).toContainText('Error:');
    await expect(failing).toContainText('· línea 2');
    // Once each line, not once per example
    await expect(errorLines(page)).toHaveCount(1);
    await expect(errorLines(page)).toContainText('numbers.missing.length');

    await failing.getByRole('button', { name: /^Pregúntale al tutor por qué falla/ }).click();
    await expect(conversation(page)).toContainText('en la línea 2');
  });

  test('«Consola» enseña lo que escribe el código, al cargar y en cada ejemplo, y las comprobaciones ocultas no enseñan nada', async ({
    page,
  }) => {
    await runCode(page, WITH_CONSOLE);
    await expect(results(page)).toContainText('Consola, al cargar el código:');
    await expect(results(page).getByText('cargado', { exact: true })).toBeVisible();
    // One «Consola» under each visible example; the two hidden checks also write, and show none
    await expect(results(page).getByText('Consola:', { exact: true })).toHaveCount(
      VISIBLE_EXAMPLES,
    );
    await expect(results(page).getByText('sumo', { exact: true })).toHaveCount(VISIBLE_EXAMPLES);
    const hidden = results(page).getByText('Comprobaciones ocultas:').locator('..');
    await expect(hidden.getByRole('listitem')).toHaveCount(SUM_TESTS - VISIBLE_EXAMPLES);
    await expect(hidden).not.toContainText('sumo');
  });
});
