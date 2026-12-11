import { expect, test, type Locator, type Page } from '@playwright/test';

import { DAW_ENGLISH_GROUP_ID } from '../../src/app/data/mock/fixtures/users';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { failNextRequest } from '../support/dev-toolbar';
import { expectNoPageScroll } from '../support/layout';
import { startAs, USERS } from '../support/session';
import { ATTEMPTS, GROUPS, historyUrl } from '../support/teacher';

/** The widths of the history's ficha (09): the phone, the tablet and two desktops. */
const HISTORY_VIEWPORTS = [
  { name: 'móvil', width: 375, height: 812 },
  { name: 'tableta', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
] as const;

/** «Pistas por ejercicio, bloque a bloque», the chart of «Evolución del grupo». */
function chart(page: Page): Locator {
  return page.getByRole('list', { name: 'Pistas por ejercicio, bloque a bloque' });
}

/** «Bloque a bloque»: each block, its exercises and its due dates. */
function blockTable(page: Page): Locator {
  return page.getByRole('table', { name: 'Cifras de cada bloque y de sus ejercicios' });
}

/** «El alumnado, bloque a bloque»: each student, by name, in each block. */
function studentTable(page: Page): Locator {
  return page.getByRole('table', { name: 'Ejercicios superados por cada alumno en cada bloque' });
}

/** Opens the history of 1.º DAW A, Programación básica: five blocks worked, four by the class. */
async function openBasic(page: Page): Promise<void> {
  await page.goto(historyUrl(GROUPS.basic));
  await expect(chart(page)).toBeVisible();
}

// Histórico (ficha 09, steps 4.4 and 4.5, redone in 7.4d) with the simulated data
test.describe('histórico', () => {
  test(
    'accesibilidad: la evolución, los bloques y el alumnado, en cada ancho y sin desplazarse de lado',
    A11Y,
    async ({ page }) => {
      test.slow();
      await startAs(page, USERS.teacher);
      await openBasic(page);
      await expect(blockTable(page)).toBeVisible();
      await expect(studentTable(page)).toBeVisible();
      for (const { name, width, height } of HISTORY_VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, name);
        await expectNoPageScroll(page, name, { vertical: false });
      }
    },
  );

  test('accesibilidad: sin grupos', A11Y, async ({ page }) => {
    await startAs(page, USERS.teacherWithoutGroups);
    await page.goto(historyUrl());
    await expect(page.getByText('Aún no tienes grupos')).toBeVisible();
    await expectNoAxeViolations(page, 'sin grupos');
  });

  test('abrir sin grupo lleva al de actividad más reciente, con su tendencia', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await page.goto(historyUrl());
    await expect(
      page.getByRole('heading', { level: 1, name: '1.º DAW A · Histórico' }),
    ).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Grupo' })).toContainText(
      '1.º DAW A · Programación básica',
    );
    await expect(
      page.getByText('Las pistas bajan de 1,1 a 0,0 por ejercicio', { exact: false }),
    ).toBeVisible();
    // A bar per started block; the retake, worked by one student, says so
    await expect(chart(page).getByRole('listitem')).toHaveCount(5);
    await expect(chart(page).getByRole('listitem').last()).toContainText('1 alumno');
  });

  test('«Bloque a bloque»: cuándo, sus ejercicios y su entrega con quién falta', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await openBasic(page);
    const table = blockTable(page);
    await expect(table.getByRole('row', { name: /^Tema 2: Vectores/ })).toContainText('13 oct');
    // Its exercises under it (the first: the retake repeats it)
    await expect(table.getByRole('row', { name: /^Máximo de un vector/ }).first()).toContainText(
      '24 de 24',
    );
    // The due date of Tema 4, with who is missing by name
    await expect(table.getByText('40 de 72 a tiempo')).toBeVisible();
    await expect(table.getByText('Faltan 19:')).toBeVisible();
    await expect(table).toContainText('Hugo Sánchez Ferrer');
    // The retake, still without submissions
    await expect(table.getByText('Nadie ha entregado todavía')).toBeVisible();
  });

  test('del alumnado a un intento y «Volver al histórico» al mismo grupo', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await openBasic(page);
    const cell = studentTable(page).getByRole('button', {
      name: 'Hugo Sánchez Ferrer, Tema 2: Vectores: 1 de 2 superados. Ver sus ejercicios',
    });
    await cell.click();
    await page.getByRole('menuitem', { name: /Máximo de un vector/ }).click();
    await expect(page).toHaveURL(new RegExp(`/docente/historico/${ATTEMPTS.leftFailing}`));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Hugo Sánchez Ferrer' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Volver al histórico' }).click();
    await expect(page).toHaveURL(historyUrl(GROUPS.basic));
    await expect(chart(page)).toBeVisible();
  });

  test('cambiar de grupo: con un solo bloque no hay gráfica', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await openBasic(page);
    await page.getByRole('combobox', { name: 'Grupo' }).click();
    await page
      .getByRole('option', { name: '1.º DAW A · Desarrollo web en entorno cliente' })
      .click();
    await expect(page).toHaveURL(historyUrl(GROUPS.web));
    await expect(
      page.getByText('Aún no hay evolución que comparar: el grupo solo ha trabajado un bloque.'),
    ).toBeVisible();
    await expect(chart(page)).toHaveCount(0);
    await expect(
      blockTable(page).getByRole('row', { name: /^Tema 1: Validación de formularios/ }),
    ).toBeVisible();
  });

  test('accesibilidad: un grupo sin actividad', A11Y, async ({ page }) => {
    // The administration sees every group, also a split of another teacher with nothing yet
    await startAs(page, USERS.admin);
    await page.goto(historyUrl(DAW_ENGLISH_GROUP_ID));
    await expect(page.getByText('Este grupo aún no tiene actividad')).toBeVisible();
    await expectNoAxeViolations(page, 'sin actividad');
  });

  test('la pestaña lleva el grupo, y cambia al elegir otro (7.4c)', async ({ page }) => {
    // The administration sees every group of the school: it opens with 1.º DAM B
    await startAs(page, USERS.admin);
    await page.goto(historyUrl());
    await expect(
      page.getByRole('heading', { level: 1, name: '1.º DAM B · Histórico' }),
    ).toBeVisible();
    await expect(page).toHaveTitle('1.º DAM B · Histórico · TutorIA');

    await page.getByRole('combobox', { name: 'Grupo' }).click();
    await page
      .getByRole('option', { name: '1.º DAW A · Programación básica', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: '1.º DAW A · Histórico' }),
    ).toBeVisible();
    await expect(page).toHaveTitle('1.º DAW A · Histórico · TutorIA');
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
      // Without a group in the URL, the one with the latest activity
      await expect(chart(page)).toBeVisible();

      // The history of another group
      await failNextRequest(page, 'Servicio no disponible');
      await page.getByRole('combobox', { name: 'Grupo' }).click();
      await page
        .getByRole('option', { name: '1.º DAW A · Desarrollo web en entorno cliente' })
        .click();
      await expect(page.getByRole('alert')).toContainText('no está disponible');
      await page.getByRole('button', { name: 'Reintentar' }).click();
      await expect(
        page.getByText('Aún no hay evolución que comparar: el grupo solo ha trabajado un bloque.'),
      ).toBeVisible();
    },
  );
});
