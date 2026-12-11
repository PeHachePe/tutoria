import { expect, test, type Locator, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { expectNoPageScroll, VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';

/** The list of subjects, named by its count («21 asignaturas»). */
function subjectList(page: Page): Locator {
  return page.getByRole('list', { name: /asignatura/ });
}

/** Opens Asignaturas and waits for its list. */
async function openSubjects(page: Page): Promise<void> {
  await page.goto(APP_PATHS.admin.subjects);
  await expect(subjectList(page).getByRole('listitem').first()).toBeVisible();
}

// The subjects of the administration (ficha 12, step 7.4k5: before, a section of Sistema) with the
// simulated data. Moved here from the e2e of Sistema in 7.4g1; the rest of the screen, in 7.4g4.
test.describe('asignaturas', () => {
  test.beforeEach(async ({ page }) => {
    await startAs(page, USERS.admin);
  });

  test(
    'accesibilidad: la lista y el diálogo de asignatura con errores, en cada ancho',
    A11Y,
    async ({ page }) => {
      test.slow();
      await openSubjects(page);
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `lista, ${name}`);
        // 1.8: no screen of the administration scrolls sideways on a phone
        await expectNoPageScroll(page, `lista, ${name}`, { vertical: false });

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

  test('crear «Bases de datos II» la pone en su sitio por orden', async ({ page }) => {
    await openSubjects(page);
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

    await page
      .getByRole('searchbox', { name: 'Buscar por nombre, en cualquier idioma' })
      .fill('bases de datos');
    const subjects = subjectList(page).getByRole('listitem');
    await expect(subjects).toHaveCount(2);
    await expect(subjects.nth(0)).toContainText('Bases de datos');
    await expect(subjects.nth(1)).toContainText('Bases de datos II');
  });
});
