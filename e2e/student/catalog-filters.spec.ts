import { expect, test, type Locator, type Page } from '@playwright/test';

import { DAW_CLASS_ID, DAW_WEB_GROUP_ID } from '../../src/app/data/mock/fixtures/users';
import { fixtureId } from '../../src/app/data/mock/fixtures/fixture-id';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { helpPanel } from '../support/guide';
import { startAs, type SeedVariant, USERS } from '../support/session';
import { exerciseCard } from '../support/workspace';

const BASIC = 'Programación básica';
const WEB = 'Desarrollo web en entorno cliente';
/** Both in «Tema 4», which stays open: the first is submitted («Repasar»), the second not started. */
const SUBMITTED = 'Contar vocales en una cadena';
const NOT_SUBMITTED = 'Año bisiesto';

/** The search box and the status select of the catalog. */
function searchBox(page: Page): Locator {
  return page.getByRole('searchbox', { name: 'Buscar por título o contenido' });
}
function statusSelect(page: Page): Locator {
  return page.getByRole('combobox', { name: 'Estado' });
}

/** The query of the URL, as the router writes it a moment after the change. */
function query(page: Page): string {
  return new URL(page.url()).search;
}

/** Her «Desarrollo web» in a class of the past school year, as the repeaters of 1.º DAW A had it. */
const WEB_IN_PAST_YEAR: SeedVariant = (tables) => {
  const pastClass = fixtureId('class', 99);
  return {
    ...tables,
    classes: [
      ...tables.classes,
      {
        ...tables.classes.find(({ id }) => id === DAW_CLASS_ID)!,
        id: pastClass,
        schoolYear: '2025/26',
      },
    ],
    groups: tables.groups.map((group) =>
      group.id === DAW_WEB_GROUP_ID ? { ...group, classId: pastClass } : group,
    ),
    classMembers: [
      ...tables.classMembers,
      { classId: pastClass, userId: USERS.student, outcome: 'repeats' },
    ],
  };
};

// Searching and filtering the catalog (ficha 02, steps 7.4b and 7.4h1) with the simulated data
test.describe('catálogo: filtros y cursos', () => {
  test('la pestaña de un grupo del curso pasado va al final y dice su curso', async ({ page }) => {
    await startAs(page, USERS.student, { seed: WEB_IN_PAST_YEAR });
    await page.goto('/alumno');
    await expect(page.getByRole('tablist', { name: 'Asignaturas' }).getByRole('tab')).toHaveText([
      BASIC,
      `${WEB} · 2025/26`,
    ]);
    await expect(page.getByRole('tab', { name: BASIC })).toHaveAttribute('aria-selected', 'true');
  });

  test.describe('con la búsqueda y el estado', () => {
    test.beforeEach(async ({ page }) => {
      await startAs(page, USERS.student);
      await page.goto(`/alumno`);
      await expect(exerciseCard(page, SUBMITTED)).toBeVisible();
    });

    test('buscar por una palabra del título deja los que la llevan, con `?buscar=` en la URL', async ({
      page,
    }) => {
      await searchBox(page).fill('vector');
      await expect.poll(() => query(page)).toBe('?buscar=vector');
      await expect(page.getByText(/^\d+ ejercicios? de \d+$/)).toBeVisible();
      await expect(exerciseCard(page, 'Media de un vector con dos decimales')).toBeVisible();
      await expect(exerciseCard(page, SUBMITTED)).toHaveCount(0);
      await expect(exerciseCard(page, NOT_SUBMITTED)).toHaveCount(0);

      await page.reload();
      await expect(searchBox(page)).toHaveValue('vector');
      await expect(exerciseCard(page, SUBMITTED)).toHaveCount(0);
    });

    test('también busca en los contenidos, sin tildes ni mayúsculas', async ({ page }) => {
      // «Año bisiesto» practises «operadores lógicos», which its title does not say
      await searchBox(page).fill('OPERADORES LOGICOS');
      await expect.poll(() => query(page)).toContain('?buscar=');
      await expect(exerciseCard(page, NOT_SUBMITTED)).toBeVisible();
      await expect(exerciseCard(page, SUBMITTED)).toHaveCount(0);
    });

    test('«Estado» filtra por «Sin entregar», con `?estado=` en la URL, y «Todos» lo quita', async ({
      page,
    }) => {
      await statusSelect(page).click();
      await page.getByRole('option', { name: 'Sin entregar' }).click();
      await expect.poll(() => query(page)).toBe('?estado=sin-entregar');
      await expect(exerciseCard(page, NOT_SUBMITTED)).toBeVisible();
      await expect(exerciseCard(page, SUBMITTED)).toHaveCount(0);

      await statusSelect(page).click();
      await page.getByRole('option', { name: 'Todos' }).click();
      await expect.poll(() => query(page)).toBe('');
      await expect(exerciseCard(page, SUBMITTED)).toBeVisible();
    });

    test('sin coincidencias, «Ningún ejercicio coincide» y «Quitar los filtros» lo devuelve todo', async ({
      page,
    }) => {
      await page.goto('/alumno?buscar=zzzz&estado=entregados');
      await expect(page.getByRole('heading', { name: 'Ningún ejercicio coincide' })).toBeVisible();
      await expect(page.getByRole('heading', { level: 3 })).toHaveCount(0);

      await page.getByRole('button', { name: 'Quitar los filtros' }).click();
      await expect(page.getByRole('heading', { name: 'Ningún ejercicio coincide' })).toHaveCount(0);
      await expect.poll(() => query(page)).toBe('');
      await expect(searchBox(page)).toHaveValue('');
      await expect(exerciseCard(page, SUBMITTED)).toBeVisible();
    });

    test(
      'accesibilidad: pasa axe con un filtro puesto y sin coincidencias',
      A11Y,
      async ({ page }) => {
        await page.goto('/alumno?buscar=vector&estado=sin-entregar');
        await expect(page.getByText(/^\d+ ejercicios? de \d+$/)).toBeVisible();
        await expectNoAxeViolations(page, 'con un filtro');
        await page.goto('/alumno?buscar=zzzz');
        await expect(
          page.getByRole('heading', { name: 'Ningún ejercicio coincide' }),
        ).toBeVisible();
        await expectNoAxeViolations(page, 'sin coincidencias');
      },
    );

    test('`?` abre y cierra la ayuda, y escribiendo en un campo no hace nada', async ({ page }) => {
      await searchBox(page).fill('vec');
      await searchBox(page).press('Shift+?');
      await expect(searchBox(page)).toHaveValue('vec?');
      await expect(helpPanel(page)).toHaveCount(0);

      await page.locator('body').click({ position: { x: 5, y: 5 } });
      await page.keyboard.press('Shift+?');
      await expect(helpPanel(page)).toBeVisible();
      await page.keyboard.press('Shift+?');
      await expect(helpPanel(page)).toHaveCount(0);
    });
  });
});
