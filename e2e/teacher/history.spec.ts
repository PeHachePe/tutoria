import { expect, test, type Locator, type Page } from '@playwright/test';

import { DAW_ENGLISH_GROUP_ID } from '../../src/app/data/mock/fixtures/users';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { failNextRequest } from '../support/dev-toolbar';
import { expectNoPageScroll } from '../support/layout';
import { startAs, USERS } from '../support/session';
import { BLOCKS, GROUPS, historyUrl } from '../support/teacher';

/** The widths of the history's ficha (09): the phone, the tablet and two desktops. */
const HISTORY_VIEWPORTS = [
  { name: 'móvil', width: 375, height: 812 },
  { name: 'tableta', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
] as const;

/** «Pistas por ejercicio, bloque a bloque», a bar per block as a link. */
function chart(page: Page): Locator {
  return page.getByRole('list', { name: 'Pistas por ejercicio, bloque a bloque' });
}

/** The bar of a block, by the start of its title. */
function bar(page: Page, title: string): Locator {
  return chart(page).getByRole('link', { name: new RegExp(`^${title}: `) });
}

/** The heading of the chosen block, under the chart. */
function chosenBlock(page: Page, title: string): Locator {
  return page.getByRole('heading', { level: 2, name: title, exact: true });
}

/** Opens the history of 1.º DAW A, Programación básica: five blocks worked, four by the class. */
async function openBasic(page: Page, block?: string): Promise<void> {
  await page.goto(historyUrl(GROUPS.basic, block));
  await expect(chart(page)).toBeVisible();
}

// Histórico (ficha 09, steps 4.4 and 4.5) with the simulated data
test.describe('histórico', () => {
  test(
    'accesibilidad: un bloque con entrega y quién falta, en cada ancho y sin desplazarse de lado',
    A11Y,
    async ({ page }) => {
      test.slow();
      await startAs(page, USERS.teacher);
      await openBasic(page);
      // The last block worked by half the class, with its deadline and who is missing
      await expect(chosenBlock(page, 'Tema 4: Cadenas y formato')).toBeVisible();
      await expect(page.getByText(/Faltan 19/).first()).toBeVisible();
      for (const { name, width, height } of HISTORY_VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `con entrega, ${name}`);
        await expectNoPageScroll(page, `con entrega, ${name}`, { vertical: false });
      }
    },
  );

  test('accesibilidad: sin grupos', A11Y, async ({ page }) => {
    await startAs(page, USERS.teacherWithoutGroups);
    await page.goto(historyUrl());
    await expect(page.getByText('Aún no tienes grupos')).toBeVisible();
    await expectNoAxeViolations(page, 'sin grupos');
  });

  test('elegir un bloque desde su barra: la URL, aria-current, sus cifras y el foco', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await openBasic(page);
    await expect(bar(page, 'Tema 4: Cadenas y formato')).toHaveAttribute('aria-current', 'true');
    await expect(page.getByText('Las pistas bajan de 1,1 a 0,0 por ejercicio')).toBeVisible();

    const vectors = bar(page, 'Tema 2: Vectores');
    await vectors.click();
    await expect(page).toHaveURL(historyUrl(GROUPS.basic, BLOCKS.vectors));
    await expect(vectors).toHaveAttribute('aria-current', 'true');
    await expect(bar(page, 'Tema 4: Cadenas y formato')).not.toHaveAttribute('aria-current');
    await expect(vectors).toBeFocused();
    await expect(chosenBlock(page, 'Tema 2: Vectores')).toBeVisible();
    // Its figures, its deadline and its exercises
    const exercises = page.getByRole('region', { name: 'Ejercicios del bloque' });
    await expect(exercises.getByRole('table')).toContainText('Máximo de un vector');
    await expect(page.getByText('Ejercicios superados')).toBeVisible();

    // The block of the URL survives a reload
    await page.reload();
    await expect(chosenBlock(page, 'Tema 2: Vectores')).toBeVisible();
    await expect(bar(page, 'Tema 2: Vectores')).toHaveAttribute('aria-current', 'true');
  });

  test('cambiar de grupo quita el bloque; con un solo bloque no hay gráfica', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await openBasic(page, BLOCKS.vectors);
    await page.getByRole('combobox', { name: 'Grupo' }).click();
    await page
      .getByRole('option', { name: '1.º DAW A · Desarrollo web en entorno cliente' })
      .click();
    await expect(page).toHaveURL(historyUrl(GROUPS.web));
    await expect(
      page.getByText('Aún no hay evolución que comparar: el grupo solo ha trabajado un bloque.'),
    ).toBeVisible();
    await expect(chart(page)).toHaveCount(0);
    await expect(chosenBlock(page, 'Tema 1: Validación de formularios')).toBeVisible();
  });

  test('accesibilidad: un grupo sin actividad', A11Y, async ({ page }) => {
    // The administration sees every group, also a split of another teacher with nothing yet
    await startAs(page, USERS.admin);
    await page.goto(historyUrl(DAW_ENGLISH_GROUP_ID));
    await expect(page.getByText('Este grupo aún no tiene actividad')).toBeVisible();
    await expectNoAxeViolations(page, 'sin actividad');
  });

  test(
    'si falla la carga de los grupos o la del histórico, «Reintentar» la recupera',
    A11Y,
    async ({ page }) => {
      await startAs(page, USERS.teacher);
      await openBasic(page);

      // The groups, on arriving from another screen
      await page.getByRole('link', { name: 'Ejercicios' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
      await failNextRequest(page, 'Sin conexión');
      await page.getByRole('link', { name: 'Histórico' }).click();
      await expect(page.getByRole('alert')).toContainText('No hay conexión');
      await expectNoAxeViolations(page, 'error de los grupos');
      await page.getByRole('button', { name: 'Reintentar' }).click();
      // Without a group in the URL, the one the live panel opens with
      await expect(chosenBlock(page, 'Tema 1: Validación de formularios')).toBeVisible();

      // The history of another group
      await failNextRequest(page, 'Servicio no disponible');
      await page.getByRole('combobox', { name: 'Grupo' }).click();
      await page.getByRole('option', { name: '1.º DAW A · Programación básica' }).click();
      await expect(page.getByRole('alert')).toContainText('no está disponible');
      await page.getByRole('button', { name: 'Reintentar' }).click();
      await expect(chart(page)).toBeVisible();
    },
  );
});
