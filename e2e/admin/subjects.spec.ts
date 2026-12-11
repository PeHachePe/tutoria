import { expect, test, type Locator, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { expectNoPageScroll, VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';

/** The list of subjects, named by its count («21 asignaturas»). */
function subjectList(page: Page): Locator {
  return page.getByRole('list', { name: /asignatura/ });
}

/** The search box of Asignaturas. */
function search(page: Page): Locator {
  return page.getByRole('searchbox', { name: 'Buscar por nombre, en cualquier idioma' });
}

/** Opens Asignaturas and waits for its list. */
async function openSubjects(page: Page): Promise<void> {
  await page.goto(APP_PATHS.admin.subjects);
  await expect(subjectList(page).getByRole('listitem').first()).toBeVisible();
}

// The subjects of the administration (ficha 12, step 7.4k5: before, a section of Sistema) with the
// simulated data. Moved here from the e2e of Sistema in 7.4g1 and completed in 7.4g4.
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

    await search(page).fill('bases de datos');
    const subjects = subjectList(page).getByRole('listitem');
    await expect(subjects).toHaveCount(2);
    await expect(subjects.nth(0)).toContainText('Bases de datos');
    await expect(subjects.nth(1)).toContainText('Bases de datos II');
  });

  test('Sistema ya no tiene «Nueva asignatura»: las asignaturas tienen su pantalla', async ({
    page,
  }) => {
    await page.goto(APP_PATHS.admin.system);
    await expect(page.getByRole('heading', { level: 1, name: 'Sistema' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nueva asignatura' })).toHaveCount(0);
  });

  test('«Editar» y guardar dan «Asignatura guardada» y el nombre nuevo se busca', async ({
    page,
  }) => {
    await openSubjects(page);
    await search(page).fill('programación básica');
    await page.getByRole('button', { name: 'Editar Programación básica' }).click();
    const dialog = page.getByRole('dialog', { name: 'Editar la asignatura' });
    await dialog.getByRole('textbox', { name: 'Nombre en inglés' }).fill('Basic coding');
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Asignatura guardada')).toBeVisible();

    await search(page).fill('basic coding');
    await expect(subjectList(page).getByRole('listitem')).toHaveCount(1);
    await expect(subjectList(page)).toContainText('Programación básica');
  });

  test('«programacion», «basic programming» y «programacio basica» encuentran «Programación básica», y la búsqueda sigue en la URL', async ({
    page,
  }) => {
    await openSubjects(page);
    await search(page).fill('programacion');
    await expect(page.getByText('4 asignaturas de 21')).toBeVisible();
    await expect(subjectList(page)).toContainText('Programación básica');
    await expect.poll(() => new URL(page.url()).searchParams.get('buscar')).toBe('programacion');

    // The names in the other languages find it too, with or without accents
    for (const name of ['basic programming', 'programacio basica']) {
      await search(page).fill(name);
      await expect(subjectList(page).getByRole('listitem')).toHaveCount(1);
      await expect(subjectList(page)).toContainText('Programación básica');
    }

    // The router writes the search a moment later: the reload must not come first (D-177)
    await expect
      .poll(() => new URL(page.url()).searchParams.get('buscar'))
      .toBe('programacio basica');
    await page.reload();
    await expect(search(page)).toHaveValue('programacio basica');
    await expect(subjectList(page).getByRole('listitem')).toHaveCount(1);
  });

  test('«Quitar la búsqueda» deja la lista entera con el foco en el buscador', async ({ page }) => {
    await openSubjects(page);
    await search(page).fill('zzz');
    await expect(page.getByText('Ninguna asignatura coincide')).toBeVisible();

    await page.getByRole('button', { name: 'Quitar la búsqueda' }).click();
    await expect(search(page)).toHaveValue('');
    await expect(search(page)).toBeFocused();
    await expect(page.getByText('21 asignaturas', { exact: true })).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.has('buscar')).toBe(false);
  });

  test('paginar deja la página en la URL y el foco en la lista', async ({ page }) => {
    await openSubjects(page);
    await expect(page.getByText('1 – 10 de 21')).toBeVisible();
    await page.getByRole('button', { name: 'Página siguiente' }).click();

    await expect(page.getByText('11 – 20 de 21')).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.get('pagina')).toBe('2');
    await expect(subjectList(page)).toBeFocused();
  });
});
