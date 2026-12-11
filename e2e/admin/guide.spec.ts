import { expect, type Page, test } from '@playwright/test';

import { ADMIN_ANCHORS } from '../../src/app/core/guide/anchors/admin-anchors';
import { actionFor } from '../manual/actions';
import { startFromPanel } from '../manual/panel';
import { followTour } from '../manual/tour';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import {
  beaconCutout,
  beacons,
  expectTourEnded,
  followToLast,
  followUntil,
  globe,
  globeButton,
  globeProgress,
  helpPanel,
  openHelp,
  overlap,
  waitForGlobe,
} from '../support/guide';
import { VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';
import { openUsers } from '../support/admin';

const USERS_PATH = '/admin/usuarios';
const SYSTEM_PATH = '/admin/sistema';
const CREATE_CLASS = 'Crear una clase y matricular a su alumnado';
/** The steps of the welcome: Asignaturas and Informes joined the menu in 7.4k5. */
const WELCOME_STEPS = 18;

function firstSteps(page: Page) {
  return helpPanel(page).getByRole('region', { name: 'Primeros pasos' });
}

/** The Material dialog open now, apart from the globe (also a dialog). */
function materialDialog(page: Page) {
  return page.locator('mat-dialog-container');
}

// The guided help of the administration (ficha 13, step 7.0b2)
test.describe('ayuda guiada de la administración', () => {
  test(`la bienvenida, en ${WELCOME_STEPS} pasos, acaba en «Dar de alta un usuario», que no avanza con el formulario vacío`, async ({
    page,
  }) => {
    test.slow();
    await startAs(page, USERS.admin, { welcomeSeen: false });
    await page.goto(USERS_PATH);

    expect((await waitForGlobe(page)).title).toBe('¡Hola, Administración!');
    await expect(globeProgress(page)).toHaveText(`Paso 1 de ${WELCOME_STEPS}`);
    expect(await followToLast(page)).toHaveLength(WELCOME_STEPS);
    await globeButton(page, 'Siguiente: Dar de alta un usuario').click();

    const save = await followUntil(page, 'La cuenta');
    // Empty, the dialog says what is missing and stays open: the task waits
    await page.locator(`[data-guide="${ADMIN_ANCHORS.userDialogSave}"]`).click();
    await expect(materialDialog(page).getByText('Escribe el nombre')).toBeVisible();
    await expect(globe(page).locator('.driver-popover-title')).toHaveText('La cuenta');

    await actionFor(ADMIN_ANCHORS.userDialogSave)(
      page,
      page.locator(`[data-guide="${ADMIN_ANCHORS.userDialogSave}"]`),
    );
    await expect(materialDialog(page)).toHaveCount(0);
    expect((await waitForGlobe(page, save.at(-1)!)).title).toBe('Ya puede entrar');
  });

  for (const viewport of [VIEWPORTS[2], VIEWPORTS[0]]) {
    test(`«${CREATE_CLASS}» sigue al cruzar a Grupos, a ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await startAs(page, USERS.admin);
      await page.goto(USERS_PATH);
      await openHelp(page);
      await firstSteps(page).getByRole('button', { name: CREATE_CLASS }).click();

      expect((await waitForGlobe(page)).title).toBe('Grupos');
      await page
        .getByRole('navigation', { name: 'Principal' })
        .getByRole('link', { name: 'Grupos' })
        .click();
      await expect(page).toHaveURL(/docente\/grupos/);
      expect((await waitForGlobe(page)).title).toBe('Añadir clase');
    });
  }

  test('«Probar el proveedor de IA» acaba enseñando el resultado', async ({ page }) => {
    await startAs(page, USERS.admin);
    await page.goto(USERS_PATH);
    await startFromPanel(page, 'test-provider');

    await followUntil(page, 'El resultado');
    await expect(page.locator(`[data-guide="${ADMIN_ANCHORS.systemResults}"]`)).not.toBeEmpty();
  });

  for (const [id, path, dialogName] of [
    ['enroll-in-subject', '/docente/grupos', /^Matricular/],
    ['reset-password', USERS_PATH, /contraseña/i],
  ] as const) {
    test(`una tarea de un menú (${id}) acaba con su diálogo abierto y el foco dentro`, async ({
      page,
    }) => {
      await startAs(page, USERS.admin);
      await page.goto(path);
      await startFromPanel(page, id);
      await followTour(page);
      await expectTourEnded(page);

      const dialog = page.getByRole('dialog', { name: dialogName });
      await expect(dialog).toBeVisible();
      expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(
        true,
      );
    });
  }

  test('«Ver su trayectoria» explica por qué no está en el menú de una cuenta sin clases (7.4c)', async ({
    page,
  }) => {
    await startAs(page, USERS.admin);
    // Marina is new this year and has been in no class: the menu of her account has no trajectory
    await openUsers(page, `${USERS_PATH}?buscar=Marina`);
    await startFromPanel(page, 'trajectory');

    const steps = await followTour(page);
    expect(steps.at(-1)?.title).toBe('Esta cuenta no tiene trayectoria');
    expect(steps.at(-1)?.text).toContain('Solo la tiene quien ha estado en alguna clase');
    await expectTourEnded(page);
  });

  for (const path of ['/docente/en-vivo', '/docente/bloques', '/docente/grupos']) {
    test(`el recorrido de ${path}, que la administración comparte con el docente, no habla de «tu» grupo (7.4c)`, async ({
      page,
    }) => {
      await startAs(page, USERS.admin);
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await (await openHelp(page)).getByRole('button', { name: /Recorrer esta pantalla/ }).click();

      const globes = await followToLast(page);
      expect(globes.length).toBeGreaterThan(1);
      for (const { title, text } of globes) {
        expect(`${title} ${text}`).not.toMatch(/\b(tu|tus)\s+(grupo|clase|alumnado|asignatura)/i);
      }
    });
  }

  test('una baliza resalta su pieza, con el globo a su lado', async ({ page }) => {
    await startAs(page, USERS.admin);
    await page.goto(USERS_PATH);
    await (await openHelp(page)).getByRole('button', { name: /^Ayuda de esta pantalla/ }).click();

    await beacons(page).first().click();
    await expect(globe(page)).toBeVisible();
    const cutout = await beaconCutout(page);
    expect(cutout).not.toBeNull();
    expect(overlap(cutout, await globe(page).boundingBox())).toBe(false);
  });

  test(
    'accesibilidad: pasa axe con la bienvenida, el panel y las balizas',
    A11Y,
    async ({ page }) => {
      test.slow();
      await startAs(page, USERS.admin, { welcomeSeen: false });
      await page.goto(USERS_PATH);
      await waitForGlobe(page);
      await expectNoAxeViolations(page, 'bienvenida');
      await globeButton(page, 'Saltar la bienvenida').click();
      await expectTourEnded(page);

      for (const { name, width, height } of [VIEWPORTS[2], VIEWPORTS[0]]) {
        await page.setViewportSize({ width, height });
        for (const path of [USERS_PATH, SYSTEM_PATH]) {
          await page.goto(path);
          await openHelp(page);
          await expectNoAxeViolations(page, `panel en ${path} a ${name}`);
          await helpPanel(page)
            .getByRole('button', { name: /^Ayuda de esta pantalla/ })
            .click();
          await expect(beacons(page).first()).toBeFocused();
          await expectNoAxeViolations(page, `balizas en ${path} a ${name}`);
          await page.keyboard.press('Escape');
          await expect(beacons(page)).toHaveCount(0);
        }
      }
    },
  );
});
