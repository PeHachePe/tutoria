import { expect, test, type Locator, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { expectNoPageScroll, VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';

/** The fallbacks of the seed: Gemini with three of its own models (7.4f). */
const SEED_FALLBACKS = 3;

/** A model the demo does not find, to see the check fail (`FAILING_MODEL` of the mock). */
const FAILING_MODEL = 'fail';

/** «Proveedor de IA», the first section. */
function provider(page: Page): Locator {
  return page.getByRole('region', { name: 'Proveedor de IA' });
}

/** A fallback, by its position from 1. */
function fallback(page: Page, position: number): Locator {
  return provider(page).getByRole('group', { name: `Respaldo ${position}`, exact: true });
}

/** The result of the check, a line per model. */
function checkResult(page: Page): Locator {
  return provider(page).getByRole('list', { name: 'Resultado de la prueba' });
}

/** Chooses an option of a select. */
async function choose(page: Page, select: Locator, option: string): Promise<void> {
  await select.click();
  await page.getByRole('option', { name: option, exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/** Opens the system settings and waits for both sections. */
async function openSystem(page: Page): Promise<void> {
  await page.goto(APP_PATHS.admin.system);
  await expect(provider(page).getByRole('textbox', { name: 'Modelo principal' })).not.toHaveValue(
    '',
  );
  await expect(
    page.getByRole('list', { name: 'Asignaturas' }).getByRole('listitem').first(),
  ).toBeVisible();
}

// The system settings of the administration (ficha 12, step 5.3b) with the simulated data
test.describe('sistema', () => {
  test.beforeEach(async ({ page }) => {
    await startAs(page, USERS.admin);
  });

  test(
    'accesibilidad: con datos, la prueba bien y con un fallo, y el diálogo de asignatura, en cada ancho',
    A11Y,
    async ({ page }) => {
      test.slow();
      await openSystem(page);
      const model = provider(page).getByRole('textbox', { name: 'Modelo principal' });
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `con datos, ${name}`);
        // 1.8: no screen of the administration scrolls sideways on a phone
        await expectNoPageScroll(page, `con datos, ${name}`, { vertical: false });

        await page.getByRole('button', { name: 'Probar la conexión' }).click();
        await expect(checkResult(page).getByRole('listitem')).toHaveCount(SEED_FALLBACKS + 1);
        await expectNoAxeViolations(page, `prueba bien, ${name}`);

        await model.fill(FAILING_MODEL);
        await page.getByRole('button', { name: 'Probar la conexión' }).click();
        await expect(
          provider(page).getByText(
            'El modelo principal no responde: se mantiene el proveedor anterior.',
          ),
        ).toBeVisible();
        await expectNoAxeViolations(page, `prueba con un fallo, ${name}`);
        await page.getByRole('button', { name: 'Descartar los cambios' }).click();
        await expect(model).not.toHaveValue(FAILING_MODEL);

        await page.getByRole('button', { name: 'Nueva asignatura' }).click();
        const dialog = page.getByRole('dialog', { name: 'Nueva asignatura' });
        await dialog.getByRole('button', { name: 'Crear la asignatura' }).click();
        await expect(dialog.getByRole('textbox', { name: 'Nombre', exact: true })).toBeFocused();
        await expectNoAxeViolations(page, `diálogo de asignatura con errores, ${name}`);
        await dialog.getByRole('button', { name: 'Cancelar' }).click();
        await expect(dialog).toHaveCount(0);
      }
    },
  );

  test('elegir Groq rellena la URL y el secreto; «Guardar» espera a una prueba de lo último', async ({
    page,
  }) => {
    await openSystem(page);
    const save = page.getByRole('button', { name: 'Guardar' });
    await expect(save).toBeDisabled();
    await expect(save).toHaveAccessibleDescription('No hay cambios que guardar');

    // The provider of the main model is the first select of the section; each fallback has its own
    await choose(page, provider(page).getByRole('combobox', { name: 'Proveedor' }).first(), 'Groq');
    await expect(provider(page).getByRole('textbox', { name: 'URL base' })).toHaveValue(
      'https://api.groq.com/openai/v1',
    );
    await expect(
      provider(page).getByRole('textbox', { name: 'Nombre del secreto con la clave' }),
    ).toHaveValue('AI_GROQ_API_KEY');
    const model = provider(page).getByRole('textbox', { name: 'Modelo principal' });
    await model.fill('llama-3.3-70b-versatile');
    await expect(save).toHaveAccessibleDescription('Prueba la conexión antes de guardar');

    await page.getByRole('button', { name: 'Probar la conexión' }).click();
    await expect(checkResult(page).getByRole('listitem').first()).toContainText(
      'llama-3.3-70b-versatile: Responde en',
    );
    await expect(save).toBeEnabled();

    // Any change of what is saved asks for another check
    await model.fill('llama-3.1-8b-instant');
    await expect(save).toBeDisabled();
    await expect(checkResult(page)).toHaveCount(0);
  });

  test('con el modelo principal que falla, el aviso y sin guardar', async ({ page }) => {
    await openSystem(page);
    await provider(page).getByRole('textbox', { name: 'Modelo principal' }).fill(FAILING_MODEL);
    await page.getByRole('button', { name: 'Probar la conexión' }).click();
    await expect(
      provider(page).getByText(
        'El modelo principal no responde: se mantiene el proveedor anterior.',
      ),
    ).toBeVisible();
    await expect(checkResult(page).getByRole('listitem').first()).not.toContainText('Responde en');
    await expect(page.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  test('un respaldo de Groq se prueba, se guarda y sigue ahí al recargar', async ({ page }) => {
    await openSystem(page);
    await page.getByRole('button', { name: 'Añadir un respaldo' }).click();
    const added = fallback(page, SEED_FALLBACKS + 1);
    // The focus goes to the model of the new one
    await expect(added.getByRole('textbox', { name: 'Modelo' })).toBeFocused();
    await choose(page, added.getByRole('combobox', { name: 'Proveedor' }), 'Groq');
    await added.getByRole('textbox', { name: 'Modelo' }).fill('llama-3.1-8b-instant');

    await page.getByRole('button', { name: 'Probar la conexión' }).click();
    await expect(checkResult(page).getByRole('listitem')).toHaveCount(SEED_FALLBACKS + 2);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Proveedor de IA guardado')).toBeVisible();

    await page.reload();
    await expect(
      fallback(page, SEED_FALLBACKS + 1).getByRole('textbox', { name: 'Modelo' }),
    ).toHaveValue('llama-3.1-8b-instant');
    await expect(
      fallback(page, SEED_FALLBACKS + 1).getByRole('combobox', { name: 'Proveedor' }),
    ).toHaveText('Groq');
  });

  test('subir, bajar y quitar respaldos con el teclado', async ({ page }) => {
    await openSystem(page);
    const first = await fallback(page, 1).getByRole('textbox', { name: 'Modelo' }).inputValue();
    const second = await fallback(page, 2).getByRole('textbox', { name: 'Modelo' }).inputValue();

    // Moved, the focus stays on the same button, enabled or not at the end
    const down = page.getByRole('button', { name: 'Bajar el respaldo 1' });
    await down.focus();
    await page.keyboard.press('Enter');
    await expect(fallback(page, 1).getByRole('textbox', { name: 'Modelo' })).toHaveValue(second);
    await expect(fallback(page, 2).getByRole('textbox', { name: 'Modelo' })).toHaveValue(first);
    await expect(page.getByRole('button', { name: 'Bajar el respaldo 2' })).toBeFocused();

    await page.getByRole('button', { name: 'Subir el respaldo 2' }).focus();
    await page.keyboard.press('Enter');
    await expect(fallback(page, 1).getByRole('textbox', { name: 'Modelo' })).toHaveValue(first);
    await expect(page.getByRole('button', { name: 'Subir el respaldo 1' })).toBeFocused();

    // Removed, the focus goes to the next one or, after the last, to «Añadir un respaldo»
    await page.getByRole('button', { name: 'Quitar el respaldo 1' }).focus();
    await page.keyboard.press('Enter');
    await expect(fallback(page, 1).getByRole('textbox', { name: 'Modelo' })).toHaveValue(second);
    await expect(fallback(page, 1).getByRole('textbox', { name: 'Modelo' })).toBeFocused();
    // Each removal waits for the focus to settle: it moves after the render, and an Enter before
    // that lands on the field it moves to
    const fallbacks = provider(page).getByRole('group', { name: /^Respaldo / });
    for (let left = SEED_FALLBACKS - 1; left > 0; left--) {
      await page.getByRole('button', { name: 'Quitar el respaldo 1' }).focus();
      await page.keyboard.press('Enter');
      await expect(fallbacks).toHaveCount(left - 1);
      if (left > 1) {
        await expect(fallback(page, 1).getByRole('textbox', { name: 'Modelo' })).toBeFocused();
      }
    }
    await expect(page.getByRole('button', { name: 'Añadir un respaldo' })).toBeFocused();
  });

  test('crear «Bases de datos II» la pone en su sitio por orden', async ({ page }) => {
    await openSystem(page);
    await page.getByRole('button', { name: 'Nueva asignatura' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nueva asignatura' });
    // A name another subject shows is turned down
    await dialog.getByRole('textbox', { name: 'Nombre', exact: true }).fill('bases de DATOS');
    await dialog.getByRole('button', { name: 'Crear la asignatura' }).click();
    await expect(dialog.getByText('Ya hay una asignatura con ese nombre')).toBeVisible();

    await dialog.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Bases de datos II');
    await dialog.getByRole('textbox', { name: 'Nombre en inglés' }).fill('Databases II');
    await dialog.getByRole('button', { name: 'Crear la asignatura' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Asignatura creada')).toBeVisible();
    const subjects = page.getByRole('list', { name: 'Asignaturas' }).getByRole('listitem');
    await expect(subjects.nth(1)).toContainText('Bases de datos');
    await expect(subjects.nth(2)).toContainText('Bases de datos II');
  });
});
