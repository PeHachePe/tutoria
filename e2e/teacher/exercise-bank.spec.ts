import { expect, test, type Locator, type Page } from '@playwright/test';

import { ADVANCED_PROGRAMMING_ID, WEB_CLIENT_ID } from '../../src/app/data/mock/fixtures/subjects';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { failNextRequest, setLatency } from '../support/dev-toolbar';
import { expectNoPageScroll, VIEWPORTS } from '../support/layout';
import { SLOW_LATENCY, SLOW_START, startAs, USERS } from '../support/session';
import { bankUrl, EXERCISES, exerciseUrl } from '../support/teacher';

/** Exercises of Marta's subjects in the seed («Mis asignaturas»), the archived one aside. */
const MY_EXERCISES = 29;

/** Rows per page of the bank (`BANK_PAGE_SIZE`). */
const PAGE_SIZE = 20;

/** «Ejercicios del banco», a card per exercise. */
function bankList(page: Page): Locator {
  return page.getByRole('list', { name: 'Ejercicios del banco' });
}

/** The cards of the bank. */
function cards(page: Page): Locator {
  return bankList(page).getByRole('listitem');
}

/** The card of an exercise, by its title. */
function card(page: Page, title: string): Locator {
  return cards(page).filter({ has: page.getByRole('link', { name: title, exact: true }) });
}

/** How many exercises the bank says it shows, «29 ejercicios» or «5 ejercicios de 29». */
function count(page: Page): Locator {
  return page.getByText(/^\s*(\d+|Ningún|1) ejercicios?( de \d+)?\s*$/);
}

/** Opens the menu of actions of an exercise and returns it. */
async function openActions(page: Page, title: string): Promise<Locator> {
  await page.getByRole('button', { name: `Acciones de «${title}»` }).click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  return menu;
}

/**
 * Chooses an option of a select of the filters, clicking its field as a person would: on an empty
 * select the label covers the middle of it.
 */
async function choose(page: Page, field: string, option: string): Promise<void> {
  await page
    .getByRole('combobox', { name: field })
    .locator('xpath=ancestor::mat-form-field')
    .click();
  await page.getByRole('option', { name: option, exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/** Opens the bank and waits for its exercises. */
async function openBank(page: Page, url = bankUrl()): Promise<void> {
  await page.goto(url);
  await expect(cards(page).first()).toBeVisible();
}

// The bank of exercises (ficha 08, step 4.3) with the simulated data
test.describe('banco de ejercicios', () => {
  test.beforeEach(async ({ page }) => {
    await startAs(page, USERS.teacher);
  });

  test(
    'accesibilidad: con datos, con el menú y el diálogo de borrar, y sin resultados, en cada ancho',
    A11Y,
    async ({ page }) => {
      test.slow();
      await openBank(page);
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `con datos, ${name}`);
        // 1.8: no screen of the teacher scrolls sideways on a phone
        await expectNoPageScroll(page, `con datos, ${name}`, { vertical: false });

        const menu = await openActions(page, 'Construir una cadena de consulta');
        await expectNoAxeViolations(page, `menú de acciones, ${name}`);
        await menu.getByRole('menuitem', { name: 'Borrar' }).click();
        const dialog = page.getByRole('dialog', { name: /^¿Borrar/ });
        await expect(dialog).toBeVisible();
        await expectNoAxeViolations(page, `diálogo de borrar, ${name}`);
        await dialog.getByRole('button', { name: 'Cancelar' }).click();
        await expect(dialog).toHaveCount(0);

        await page.getByRole('searchbox', { name: 'Buscar' }).fill('nada parecido');
        await expect(page.getByText('Ningún ejercicio con estos filtros')).toBeVisible();
        await expectNoAxeViolations(page, `sin resultados, ${name}`);
        await page.getByRole('button', { name: 'Quitar los filtros' }).click();
        await expect(cards(page)).toHaveCount(PAGE_SIZE);
      }
    },
  );

  test('accesibilidad: la primera carga, con la red lenta', A11Y, async ({ context }) => {
    // A page of its own: the one of the test already starts without latency
    const slow = await context.newPage();
    await startAs(slow, USERS.teacher, { latency: SLOW_LATENCY });
    await slow.goto(bankUrl());
    await expect(slow.getByText('Cargando los ejercicios…')).toBeAttached(SLOW_START);
    await expect(slow.locator('[aria-busy=true]')).toBeVisible();
    await expectNoAxeViolations(slow, 'primera carga');
  });

  test('«Mis asignaturas» trae solo las del docente; otra se pide sin perder la búsqueda', async ({
    page,
  }) => {
    await openBank(page);
    await expect(page.getByRole('combobox', { name: 'Asignatura' })).toHaveText('Mis asignaturas');
    await expect(count(page)).toHaveText(`${MY_EXERCISES} ejercicios`);
    await expect(bankList(page)).not.toContainText('De otro docente');

    const search = page.getByRole('searchbox', { name: 'Buscar' });
    await search.fill('repetidos');
    await expect(page.getByText('Ningún ejercicio con estos filtros')).toBeVisible();

    // The other subject comes from the server: a thin bar over what is shown meanwhile
    await setLatency(page, 'Lenta');
    await choose(page, 'Asignatura', 'Programación avanzada');
    const loading = page.getByText('Cargando los ejercicios…');
    await expect(loading).toBeAttached();
    await expect(search).toHaveValue('repetidos');
    await expect(card(page, 'Quitar los repetidos')).toContainText('De otro docente');
    await expect(loading).toHaveCount(0);
    await expect(search).toHaveValue('repetidos');
    await expect.poll(() => new URL(page.url()).searchParams.get('buscar')).toBe('repetidos');
    await expect
      .poll(() => new URL(page.url()).searchParams.get('asignatura'))
      .toBe(ADVANCED_PROGRAMMING_ID);
  });

  test('buscar sin tildes, la dificultad, «Solo los míos» y la página, en la URL', async ({
    page,
  }) => {
    await openBank(page);
    const search = page.getByRole('searchbox', { name: 'Buscar' });
    await search.fill('APARICION');
    await expect(count(page)).toHaveText(`1 ejercicio de ${MY_EXERCISES}`);
    await expect(cards(page)).toHaveText([/Buscar la primera aparición de un valor/]);
    await expect(page).toHaveURL(/buscar=APARICION/);
    await search.fill('');

    await choose(page, 'Dificultad', 'Avanzada');
    await expect(page).toHaveURL(/dificultad=advanced/);
    const advanced = await cards(page).count();
    expect(advanced).toBeGreaterThan(0);
    for (const row of await cards(page).all()) await expect(row).toContainText('Avanzada');

    // With every subject, «Solo los míos» leaves out those of the other teacher
    await choose(page, 'Asignatura', 'Todas');
    await expect(cards(page).filter({ hasText: 'De otro docente' }).first()).toBeVisible();
    await page.getByRole('switch', { name: 'Solo los míos' }).click();
    await expect(page).toHaveURL(/mios=1/);
    await expect(cards(page).filter({ hasText: 'De otro docente' })).toHaveCount(0);
    await expect(cards(page).filter({ hasText: 'Tuyo' })).not.toHaveCount(0);

    // The page, also in the URL, and the focus back to the list
    await page.goto(bankUrl());
    await expect(cards(page)).toHaveCount(PAGE_SIZE);
    await page.getByRole('button', { name: 'Página siguiente' }).click();
    await expect(page).toHaveURL(/pagina=2/);
    await expect(cards(page)).toHaveCount(MY_EXERCISES - PAGE_SIZE);
    await expect(bankList(page)).toBeFocused();
    await page.reload();
    await expect(cards(page)).toHaveCount(MY_EXERCISES - PAGE_SIZE);
  });

  test('volver de un ejercicio conserva los filtros', async ({ page }) => {
    await openBank(page, bankUrl({ search: 'vector', difficulty: 'medium' }));
    await expect(page.getByRole('searchbox', { name: 'Buscar' })).toHaveValue('vector');
    const titles = await cards(page).getByRole('link').allTextContents();
    expect(titles.length).toBeGreaterThan(0);

    await cards(page).getByRole('link').first().click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Editar el ejercicio' }),
    ).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('searchbox', { name: 'Buscar' })).toHaveValue('vector');
    await expect(page.getByRole('combobox', { name: 'Dificultad' })).toHaveText('Media');
    await expect(cards(page).getByRole('link')).toHaveText(titles);
  });

  test('borrar uno sin intentos pregunta y lo quita', async ({ page }) => {
    await openBank(page);
    const title = 'Construir una cadena de consulta';
    const menu = await openActions(page, title);
    await menu.getByRole('menuitem', { name: 'Borrar' }).click();
    const dialog = page.getByRole('dialog', { name: `¿Borrar «${title}»?` });
    // It says which blocks it leaves
    await expect(dialog).toContainText('Se quitará también de los bloques de 1.º DAW A');
    await dialog.getByRole('button', { name: 'Borrar' }).click();
    await expect(page.getByText('Ejercicio borrado')).toBeVisible();
    await expect(card(page, title)).toHaveCount(0);
    await expect(count(page)).toHaveText(`${MY_EXERCISES - 1} ejercicios`);
  });

  test('lo empezado solo se archiva, y lo ajeno solo se ve y se duplica', async ({ page }) => {
    await openBank(page);
    let menu = await openActions(page, 'Contar números pares');
    await expect(menu.getByRole('menuitem')).toHaveText([
      /Editar/,
      /Probar como alumno/,
      /Duplicar/,
      /Asignar a un bloque…/,
      /Archivar/,
    ]);
    await page.keyboard.press('Escape');

    await choose(page, 'Asignatura', 'Programación avanzada');
    menu = await openActions(page, 'Quitar los repetidos');
    await expect(menu.getByRole('menuitem')).toHaveText([
      /Ver/,
      /Probar como alumno/,
      /Duplicar/,
      /Asignar a un bloque…/,
    ]);
    await menu.getByRole('menuitem', { name: 'Ver' }).click();
    await expect(page).toHaveURL(exerciseUrl(EXERCISES.foreign));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Ejercicio de otro docente' }),
    ).toBeVisible();
  });

  test('«Probar como alumno» desde el menú abre el ejercicio tal como está guardado (7.4c)', async ({
    page,
  }) => {
    await openBank(page);
    const menu = await openActions(page, 'Contar números pares');
    await menu.getByRole('menuitem', { name: 'Probar como alumno' }).click();
    const tryout = page.getByRole('dialog');
    await expect(tryout).toContainText(
      'Vista previa del ejercicio tal como está guardado: escribe, ejecuta y pide pistas como un alumno. No se guarda nada.',
    );
    await expect(tryout.getByRole('heading', { name: 'Contar números pares' })).toBeVisible();
    await expect(page).toHaveURL(bankUrl());
  });

  test('si no se puede leer el ejercicio, «Probar como alumno» lo dice y no abre nada (7.4c)', async ({
    page,
  }) => {
    await openBank(page);
    await failNextRequest(page, 'Sin conexión');
    const menu = await openActions(page, 'Contar números pares');
    await menu.getByRole('menuitem', { name: 'Probar como alumno' }).click();
    await expect(
      page.getByText('No se ha podido abrir el ejercicio. Inténtalo de nuevo.'),
    ).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('«Nuevo ejercicio» lleva la asignatura que muestra el banco', async ({ page }) => {
    await openBank(page);
    await choose(page, 'Asignatura', 'Desarrollo web en entorno cliente');
    await page.getByRole('link', { name: 'Nuevo ejercicio' }).click();
    await expect(page).toHaveURL(new RegExp(`/nuevo\\?asignatura=${WEB_CLIENT_ID}$`));
    await expect(page.getByRole('combobox', { name: 'Asignaturas' })).toHaveText(
      'Desarrollo web en entorno cliente',
    );
  });
});
