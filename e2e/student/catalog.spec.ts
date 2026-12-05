import { expect, test, type Locator, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { failNextRequest } from '../support/dev-toolbar';
import { expectNoPageScroll, REFLOW_WIDTH, VIEWPORTS } from '../support/layout';
import { onlySubmittedVisible, SLOW_LATENCY, SLOW_START, startAs, USERS } from '../support/session';

const HEADING = { level: 1, name: 'Ejercicios' } as const;
const BASIC = 'Programación básica';
const WEB = 'Desarrollo web en entorno cliente';

/** The accordion button of a block, found by the start of its title. */
function block(page: Page, title: string): Locator {
  return page.getByRole('button', { name: new RegExp(`^${title}`) });
}

/** The section of a block, with its list of exercises. */
function blockSection(page: Page, title: string): Locator {
  return page.getByRole('region', { name: new RegExp(`^${title}`) });
}

/** The tab of a subject (Material's tab nav bar, with its panel: a tablist). */
function subjectTab(page: Page, name: string): Locator {
  return page.getByRole('tablist', { name: 'Asignaturas' }).getByRole('tab', { name });
}

/** Opens the catalog from another page, so a failure set in the dev toolbar hits its request. */
async function openCatalogFromSettings(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Ejercicios' }).click();
}

// The catalog (ficha 02, steps 1.2, 1.2b and 2.5c) with the simulated data
test.describe('catálogo', () => {
  test(
    'accesibilidad: pasa axe con datos y pestañas en cada ancho, y con un error',
    A11Y,
    async ({ page }) => {
      test.slow();
      await startAs(page, USERS.student);
      await page.goto('/alumno');
      await expect(page.getByRole('heading', { name: 'Continúa donde lo dejaste' })).toBeVisible();
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `con datos, ${name}`);
      }

      await subjectTab(page, WEB).click();
      await expect(subjectTab(page, WEB)).toHaveAttribute('aria-selected', 'true');
      await expectNoAxeViolations(page, 'otra pestaña');

      await page.goto('/alumno/ajustes');
      await failNextRequest(page, 'Sin conexión');
      await openCatalogFromSettings(page);
      await expect(page.getByRole('alert')).toContainText('No hay conexión');
      await expectNoAxeViolations(page, 'error');
    },
  );

  for (const { state, user, options, shown } of [
    {
      state: 'cargando',
      user: USERS.student,
      options: { latency: SLOW_LATENCY },
      shown: (page: Page) => page.getByText('Cargando los ejercicios…'),
    },
    {
      state: 'vacío',
      user: USERS.studentWithoutClass,
      options: {},
      shown: (page: Page) => page.getByText('Aún no tienes ejercicios asignados'),
    },
    {
      state: 'con la enhorabuena',
      user: USERS.studentDone,
      options: { seed: onlySubmittedVisible(USERS.studentDone) },
      shown: (page: Page) => page.getByRole('heading', { name: /^¡Enhorabuena/ }),
    },
  ]) {
    test(`accesibilidad: pasa axe ${state}`, A11Y, async ({ page }) => {
      await startAs(page, user, options);
      await page.goto('/alumno');
      await expect(page.getByRole('heading', HEADING)).toBeVisible(SLOW_START);
      await expect(shown(page)).toBeAttached();
      await expectNoAxeViolations(page, state);
    });
  }

  test('Lucía ve sus dos asignaturas en pestañas que siguen al recargar y con «Atrás»', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    await expect(page.getByRole('tablist', { name: 'Asignaturas' }).getByRole('tab')).toHaveText([
      BASIC,
      WEB,
    ]);
    await expect(subjectTab(page, BASIC)).toHaveAttribute('aria-selected', 'true');

    await subjectTab(page, WEB).click();
    await expect(page).toHaveURL(/\?grupo=/);
    await expect(block(page, 'Tema 1: Validación de formularios')).toBeVisible();

    await page.reload();
    await expect(subjectTab(page, WEB)).toHaveAttribute('aria-selected', 'true');

    await page.goBack();
    await expect(subjectTab(page, BASIC)).toHaveAttribute('aria-selected', 'true');
    await expect(block(page, 'Tema 1: Bucles y condicionales')).toBeVisible();
  });

  test('ni el bloque oculto ni el ejercicio oculto aparecen, y la práctica se cuenta', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');

    await expect(block(page, 'Recuperación del tema 2')).toBeVisible();
    await expect(block(page, 'Repaso final')).toHaveCount(0);
    // The resit hides «Tabla de multiplicar», which is still in Tema 1
    const resit = blockSection(page, 'Recuperación del tema 2');
    await expect(resit.getByRole('heading', { level: 3 })).toHaveText([
      'Suma de los elementos de un vector',
      'Máximo de un vector',
    ]);

    const tema1 = blockSection(page, 'Tema 1: Bucles y condicionales');
    await block(page, 'Tema 1: Bucles y condicionales').click();
    await expect(
      tema1.getByRole('listitem').filter({ hasText: 'Contar números pares' }),
    ).toContainText('Repetido 1 vez');
  });

  test('el progreso cuadra con los bloques, y lo entregado empieza plegado', async ({ page }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    const buttons = page.getByRole('main').getByRole('heading', { level: 2 }).getByRole('button');
    await expect(buttons.first()).toBeVisible();

    let passed = 0;
    let total = 0;
    for (const button of await buttons.all()) {
      const [, done, all] = (await button.textContent())!.match(/(\d+)\/(\d+) superados/)!;
      passed += Number(done);
      total += Number(all);
      // What is left to do stays open; a block folds only when all of it is submitted
      if (done !== all) await expect(button).toHaveAttribute('aria-expanded', 'true');
    }
    await expect(page.getByRole('region', { name: `${passed}/${total} superados` })).toBeVisible();
    const value = await page
      .getByRole('progressbar', { name: 'Ejercicios superados' })
      .getAttribute('aria-valuenow');
    expect(Number(value)).toBeCloseTo((passed / total) * 100);
    // Tema 1 is all submitted; Tema 4 is all passed, but one is still to be submitted
    await expect(block(page, 'Tema 1: Bucles y condicionales')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expect(block(page, 'Tema 4: Cadenas y formato')).toHaveAttribute('aria-expanded', 'true');
  });

  test('cada bloque se pliega y despliega con el teclado', async ({ page }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    const toggle = block(page, 'Tema 4: Cadenas y formato');
    const list = blockSection(page, 'Tema 4: Cadenas y formato').getByRole('list');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(list).toBeHidden();

    await page.keyboard.press('Space');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(list).toBeVisible();
    await expect(list).toContainText('Listo para entregar');
  });

  for (const action of ['Empezar', 'Continuar', 'Repasar'] as const) {
    test(`«${action}» abre su ejercicio`, async ({ page }) => {
      await startAs(page, USERS.student);
      await page.goto('/alumno');
      await expect(page.getByRole('heading', { name: 'Continúa donde lo dejaste' })).toBeVisible();
      const card = page
        .getByRole('main')
        .getByRole('listitem')
        .filter({ has: page.getByRole('link', { name: new RegExp(`^${action}\\b`) }) })
        .first();
      // Folded blocks hide their cards: the first card with that action may be in one
      if (!(await card.isVisible())) {
        const section = page.getByRole('region').filter({ has: card });
        await section.getByRole('heading', { level: 2 }).getByRole('button').click();
      }
      const exercise = (await card.getByRole('heading', { level: 3 }).textContent())!.trim();

      await card.getByRole('link', { name: new RegExp(`^${action}\\b`) }).click();

      await expect(page).toHaveURL(/\/alumno\/ejercicio\//);
      await expect(page.getByRole('heading', { level: 1, name: exercise })).toBeVisible();
    });
  }

  test('Hugo ve dónde seguir, y su tarjeta abre ese ejercicio', async ({ page }) => {
    await startAs(page, USERS.studentHalfway);
    await page.goto('/alumno');
    // The attempt changed last, whichever it is in the seed: the card says its title
    const next = page.getByRole('region', { name: 'Continúa donde lo dejaste' });
    const title = (await next.getByRole('paragraph').first().textContent())!.trim();

    await next.getByRole('link', { name: /^Continuar\b/ }).click();

    await expect(page).toHaveURL(/\/alumno\/ejercicio\//);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  });

  test('con todo lo visible entregado, la enhorabuena y todos los bloques plegados', async ({
    page,
  }) => {
    await startAs(page, USERS.studentDone, { seed: onlySubmittedVisible(USERS.studentDone) });
    await page.goto('/alumno');

    await expect(page.getByRole('heading', { level: 2, name: /^¡Enhorabuena/ })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Continúa donde lo dejaste' })).toHaveCount(0);
    const buttons = page.getByRole('main').getByRole('heading', { level: 2 }).getByRole('button');
    await expect(buttons.first()).toBeVisible();
    for (const button of await buttons.all()) {
      await expect(button).toHaveAttribute('aria-expanded', 'false');
    }
  });

  test('un alumno sin clase ve que aún no tiene ejercicios', async ({ page }) => {
    await startAs(page, USERS.studentWithoutClass);
    await page.goto('/alumno');

    await expect(page.getByText('Aún no tienes ejercicios asignados')).toBeVisible();
    await expect(page.getByRole('tablist', { name: 'Asignaturas' })).toHaveCount(0);
  });

  test('si falla la carga, «Reintentar» recupera la lista', async ({ page }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno/ajustes');
    await failNextRequest(page, 'Sin conexión');

    await openCatalogFromSettings(page);
    await expect(page.getByRole('alert')).toContainText('No hay conexión');
    await page.getByRole('button', { name: 'Reintentar' }).click();

    await expect(page.getByRole('heading', { name: 'Continúa donde lo dejaste' })).toBeVisible();
  });

  test('mientras carga, enseña el esqueleto y lo anuncia', async ({ page }) => {
    await startAs(page, USERS.student, { latency: SLOW_LATENCY });
    await page.goto('/alumno');

    await expect(page.getByText('Cargando los ejercicios…')).toBeAttached(SLOW_START);
    await expect(page.locator('main [aria-busy="true"]')).toBeAttached();
    await expect(page.getByRole('heading', { name: 'Continúa donde lo dejaste' })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
  });

  test(`no se desplaza de lado a ${REFLOW_WIDTH} px ni en los anchos de la ficha`, async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    await expect(page.getByRole('heading', { name: 'Continúa donde lo dejaste' })).toBeVisible();
    for (const { name, width, height } of [
      { name: `${REFLOW_WIDTH} px`, width: REFLOW_WIDTH, height: 640 },
      ...VIEWPORTS,
    ]) {
      await page.setViewportSize({ width, height });
      await expectNoPageScroll(page, name, { vertical: false });
    }
  });
});
