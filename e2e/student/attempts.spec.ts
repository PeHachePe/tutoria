import { expect, test } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { startAs, USERS } from '../support/session';
import { ASSIGNMENTS, editor, openExercise, solveAndSubmit, SUM_TITLE } from '../support/workspace';

const EVEN_TITLE = 'Contar números pares';
const MAX_TITLE = 'Máximo de un vector';
const REVERSE_TITLE = 'Invertir un vector';
const PRACTICE_NOTE = /Estás practicando: este intento no cuenta para la clase/;

// The attempts at an assignment (ficha 03, step 2.5c) with the simulated data
test.describe('intentos', () => {
  test('accesibilidad: pasa axe con el menú de intentos abierto', A11Y, async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.twoAttempts, EVEN_TITLE);
    await page.getByRole('button', { name: 'Intento 2 de 2' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectNoAxeViolations(page, 'menú de intentos');
  });

  test('la ruta de miga lleva a la pestaña de su asignatura', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.submitted);
    const place = page.getByRole('navigation', { name: 'Ubicación' });
    await expect(place).toContainText('Tema 2: Vectores');
    await place.getByRole('link', { name: 'Programación básica' }).click();
    await expect(page).toHaveURL(/\/alumno\?grupo=/);
    await expect(
      page
        .getByRole('tablist', { name: 'Asignaturas' })
        .getByRole('tab', { name: 'Programación básica' }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  test('«Practicar de nuevo» abre el intento siguiente vacío, con la conversación desde cero y el aviso de práctica', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.withConversation, REVERSE_TITLE);
    await expect(page.getByText(PRACTICE_NOTE)).toHaveCount(0);
    await expect(page.getByText('¡Hola, Lucía!')).toHaveCount(0);
    await page.getByRole('button', { name: 'Practicar de nuevo' }).click();

    await expect(page.getByRole('button', { name: 'Intento 2 de 2' })).toBeVisible();
    await expect(page).not.toHaveURL(/intento=/);
    await expect(page.getByRole('heading', { level: 2, name: 'Código' })).toBeFocused();
    await expect(page.getByText(PRACTICE_NOTE)).toBeVisible();
    await expect(page.getByText(/^Escribe aquí la función/)).toBeVisible();
    await expect(editor(page)).not.toHaveAttribute('aria-readonly', 'true');
    // From scratch: the welcome of the tutor and its suggested questions, as in a new attempt
    const conversation = page.getByRole('group', { name: 'Conversación con el tutor' });
    await expect(conversation.getByText('¡Hola, Lucía!')).toBeVisible();
    await expect(conversation.getByRole('list', { name: 'Preguntas sugeridas' })).toBeVisible();
  });

  test('el selector abre el intento 1 en solo lectura y vuelve al último', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.twoAttempts, EVEN_TITLE);
    await page.getByRole('button', { name: 'Intento 2 de 2' }).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: /Intento 2/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await menu.getByRole('menuitem', { name: /Intento 1/ }).click();
    await expect(page).toHaveURL(/\?intento=1$/);
    await expect(page.getByRole('button', { name: 'Intento 1 de 2' })).toBeVisible();
    await expect(editor(page)).toHaveAttribute('aria-readonly', 'true');
    await expect(page.getByRole('button', { name: 'Practicar de nuevo' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Intento 1 de 2' }).click();
    await page
      .getByRole('menu')
      .getByRole('menuitem', { name: /Intento 2/ })
      .click();
    await expect(page).not.toHaveURL(/intento=/);
    await expect(page.getByRole('button', { name: 'Intento 2 de 2' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Practicar de nuevo' })).toBeVisible();
  });

  test('la recuperación abre su propio intento y, entregado, «Siguiente ejercicio» abre el siguiente del bloque', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    // The same exercise as in Tema 2, submitted there: the resit starts its own attempt
    await openExercise(page, ASSIGNMENTS.notStarted);
    await expect(page.getByRole('navigation', { name: 'Ubicación' })).toContainText(
      'Recuperación del tema 2',
    );
    await expect(page.getByRole('button', { name: /^Intento \d de/ })).toHaveCount(0);
    await expect(page.getByText('Escribe aquí la función sum')).toBeVisible();
    await expect(page.getByText(PRACTICE_NOTE)).toHaveCount(0);

    await solveAndSubmit(page);
    await page.getByRole('link', { name: 'Siguiente ejercicio' }).click();
    await expect(page.getByRole('heading', { level: 1, name: MAX_TITLE })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(ASSIGNMENTS.nextOfNotStarted));
  });

  test('con todo el bloque entregado, en lugar de «Siguiente ejercicio», «Volver a los ejercicios»', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.submitted, SUM_TITLE);
    await expect(page.getByRole('link', { name: 'Siguiente ejercicio' })).toHaveCount(0);
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Volver a los ejercicios' }),
    ).toHaveCount(2);
  });
});
