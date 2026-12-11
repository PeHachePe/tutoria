import { expect, test, type Locator, type Page } from '@playwright/test';

import { startAs, USERS } from '../support/session';

const FIZZ_BUZZ = 'FizzBuzz';

/**
 * The link of the card of the exercise in its list, with the verb of its state («Empezar: FizzBuzz»,
 * «Continuar: FizzBuzz» once opened): not the one of «Continúa donde lo dejaste», which is above.
 */
function cardLink(page: Page): Locator {
  return page
    .getByRole('tabpanel', { name: 'Programación básica' })
    .getByRole('link', { name: new RegExp(`: ${FIZZ_BUZZ}$`) });
}

/** Ways back to the catalog from an exercise: each is a real way a student has. */
const WAYS_BACK = [
  {
    name: 'la flecha «Volver a los ejercicios»',
    go: (page: Page) => page.getByRole('link', { name: 'Volver a los ejercicios' }).click(),
  },
  {
    name: '«Ejercicios» de la barra',
    go: (page: Page) => page.getByRole('banner').getByRole('link', { name: 'Ejercicios' }).click(),
  },
  { name: '«Atrás»', go: (page: Page) => page.goBack() },
] as const;

// Coming back from an exercise to the point of the list where it was (ficha 02, step 7.4n4)
test.describe('catálogo: volver de un ejercicio', () => {
  for (const way of WAYS_BACK) {
    test(`con ${way.name}, la página queda en el ejercicio y el foco en su enlace`, async ({
      page,
    }) => {
      await startAs(page, USERS.student);
      await page.goto('/alumno');
      await cardLink(page).scrollIntoViewIfNeeded();
      await expect(cardLink(page)).toBeVisible();
      await cardLink(page).click();
      await expect(page.getByRole('heading', { level: 1, name: FIZZ_BUZZ })).toBeVisible();

      await way.go(page);
      await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
      await expect(cardLink(page)).toBeFocused();
      await expect(cardLink(page)).toBeInViewport();
    });
  }

  test('volver de un ejercicio de un bloque entregado entero lo deja desplegado', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    const block = page.getByRole('button', { name: /^Tema 1: Bucles y condicionales/ });
    await expect(block).toHaveAttribute('aria-expanded', 'false');
    await block.click();
    const link = page.getByRole('link', { name: /: Contar números pares$/ });
    await link.click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Contar números pares' }),
    ).toBeVisible();

    await page.goBack();
    await expect(block).toHaveAttribute('aria-expanded', 'true');
    await expect(link).toBeFocused();
  });

  test('con un filtro que deja fuera el ejercicio, el foco va al título de la página', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno?estado=sin-empezar');
    // «Continúa donde lo dejaste» is above the filters: its exercise is passed, so the filter hides it
    await page
      .getByRole('link', { name: /^Continuar.*: Buscar la primera aparición de un valor$/ })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Buscar la primera aparición de un valor' }),
    ).toBeVisible();

    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeFocused();
  });
});
