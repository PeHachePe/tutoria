import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { simulate } from '../support/dev-toolbar';
import { expectNoPageScroll } from '../support/layout';
import { startAs, USERS } from '../support/session';
import {
  BLOCKS,
  expectLiveLoaded,
  GROUPS,
  liveUrl,
  openMenu,
  queue,
  queuedStudent,
  repeatableRandom,
  studentsTable,
  studentTab,
  studentTabs,
} from '../support/teacher';

/** Wide enough for the table of the students next to the open menu; narrower, it is a list. */
const TABLE_VIEWPORT = { width: 1440, height: 900 } as const;

/** The widths of the live panel's ficha (06): the phone, a small laptop and two desktops. */
const LIVE_VIEWPORTS = [
  { name: 'móvil', width: 375, height: 812 },
  { name: '1024', width: 1024, height: 768 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
] as const;

/** How long the class simulator runs at each step of a test that waits for it. */
const SIMULATED_STRETCH_MS = 30_000;

/** «Ritmo de la clase», the band over the class while in class. */
function rhythm(page: Page) {
  return page.getByRole('region', { name: 'Ritmo de la clase' });
}

/** The rows of the table with a student's name, header excluded. */
function studentRows(page: Page) {
  return studentsTable(page)
    .getByRole('row')
    .filter({ has: page.getByRole('cell') });
}

/** Opens the live panel of 1.º DAW A, Desarrollo web, «Tema 1: Validación de formularios». */
async function openValidation(page: Page): Promise<void> {
  await page.goto(liveUrl(GROUPS.web, BLOCKS.validation));
  await expectLiveLoaded(page);
}

/** Puts the class in class with one student stuck, and returns who. */
async function oneStuck(page: Page): Promise<string> {
  await simulate(page, 'Atascar a un alumno');
  await expect(page.getByText('En directo', { exact: true })).toBeVisible();
  return queuedStudent(page);
}

// The live panel (ficha 06, steps 4.1, 4.1b, 4.1d and 4.1e) with the simulated data
test.describe('sesión en vivo', () => {
  test.use({ viewport: TABLE_VIEWPORT });

  test.beforeEach(async ({ page }) => {
    await repeatableRandom(page);
    await startAs(page, USERS.teacher);
  });

  test(
    'accesibilidad: pasa axe fuera de clase y en clase, con la cola llena y vacía, en cada ancho',
    A11Y,
    async ({ page }) => {
      test.slow();
      await openValidation(page);
      for (const { name, width, height } of LIVE_VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await openMenu(page);
        await expectNoAxeViolations(page, `fuera de clase, ${name}, menú abierto`);
        await page.keyboard.press('Escape');
      }

      await page.setViewportSize(TABLE_VIEWPORT);
      const student = await oneStuck(page);
      for (const { name, width, height } of LIVE_VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await openMenu(page);
        await expectNoAxeViolations(page, `en clase con la cola llena, ${name}, menú abierto`);
        await page.keyboard.press('Escape');
      }

      await page.setViewportSize(TABLE_VIEWPORT);
      await queue(page)
        .getByRole('button', { name: `Marcar como atendido: ${student}` })
        .click();
      await expect(queue(page)).toContainText('Todo en orden');
      await expectNoAxeViolations(page, 'en clase con la cola vacía');
    },
  );

  test('fuera de clase: sin cola ni ritmo, y las pestañas de lo acumulado', async ({ page }) => {
    await openValidation(page);
    await expect(page.getByText('Fuera de clase', { exact: true })).toBeVisible();
    await expect(queue(page)).toHaveCount(0);
    await expect(rhythm(page)).toHaveCount(0);
    await expect(studentTabs(page).getByRole('tab')).toHaveText([
      /Todos/,
      /Han empezado/,
      /Han terminado/,
    ]);
  });

  test('«Atascar a un alumno» lo pone en la cola y «Atendido» lo quita', async ({ page }) => {
    await openValidation(page);
    const student = await oneStuck(page);
    await expect(queue(page).getByRole('heading')).toHaveText(/A quién atender\s*1/);
    await expect(queue(page)).toContainText('Falla 4 veces seguidas la misma prueba');
    await expect(rhythm(page)).toBeVisible();

    await queue(page)
      .getByRole('button', { name: `Marcar como atendido: ${student}` })
      .click();
    await expect(queue(page).getByRole('link')).toHaveCount(0);
    await expect(queue(page)).toContainText('Todo en orden');
  });

  test('«Atendido» avisa de quién sale de la cola, «Deshacer» lo devuelve y sigue al recargar', async ({
    page,
  }) => {
    await openValidation(page);
    const student = await oneStuck(page);
    const attend = queue(page).getByRole('button', { name: `Marcar como atendido: ${student}` });

    await attend.click();
    await expect(page.getByText(`${student} sale de la cola`)).toBeVisible();
    await expect(queue(page)).toContainText('Todo en orden');
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(queue(page).getByRole('link', { name: student })).toBeVisible();

    // Attended again, it stays out of the queue after a reload (it is kept for the tab)
    await attend.click();
    await expect(queue(page)).toContainText('Todo en orden');
    await page.reload();
    await expectLiveLoaded(page);
    await expect(page.getByText('En directo', { exact: true })).toBeVisible();
    await expect(queue(page)).toContainText('Todo en orden');
    await expect(queue(page).getByRole('link')).toHaveCount(0);
  });

  test('«Atascar en el chat» lo pone en la cola por lo que le dice al tutor', async ({ page }) => {
    await openValidation(page);
    await simulate(page, 'Atascar en el chat');
    await queuedStudent(page);
    await expect(queue(page)).toContainText('Le ha dicho al tutor 2 veces que no sabe seguir');
  });

  test('un alumno que sale de la ventana y pega mucho no entra en la cola', async ({ page }) => {
    await openValidation(page);
    await simulate(page, 'Provocar un patrón');
    await expect(page.getByText('En directo', { exact: true })).toBeVisible();
    await expect(queue(page)).toContainText('Todo en orden');
  });

  test('el buscador filtra la tabla y «Borrar la búsqueda» la vacía', async ({ page }) => {
    await openValidation(page);
    const search = page.getByRole('searchbox', { name: 'Buscar alumno' });
    // Without accents nor capitals, as people type
    await search.fill('aya');
    await expect(studentRows(page)).toHaveCount(1);
    await expect(studentRows(page)).toContainText('Aya Benali Haddad');

    await page.getByRole('button', { name: 'Borrar la búsqueda' }).click();
    await expect(search).toHaveValue('');
    await expect(page.getByText('1 – 8 de 24')).toBeVisible();
  });

  test('ordena por «Última actividad» y pagina de 8 en 8', async ({ page }) => {
    await openValidation(page);
    await expect(studentRows(page)).toHaveCount(8);
    await expect(page.getByText('1 – 8 de 24')).toBeVisible();

    const header = studentsTable(page).getByRole('columnheader', { name: 'Última actividad' });
    await header.click();
    // From the most recent, the first that a teacher wants
    await expect(header).toHaveAttribute('aria-sort', 'descending');
    await expect(studentRows(page).first()).toContainText('Aya Benali Haddad');

    await page.getByRole('button', { name: 'Página siguiente' }).click();
    await expect(page.getByText('9 – 16 de 24')).toBeVisible();
  });

  test('la página de la tabla no cambia con la actividad', async ({ page }) => {
    await openValidation(page);
    await page.getByRole('button', { name: 'Página siguiente' }).click();
    await expect(page.getByText('9 – 16 de 24')).toBeVisible();
    await oneStuck(page);
    await expect(page.getByText('9 – 16 de 24')).toBeVisible();
  });

  test('grupo, bloque y pestaña siguen en la URL al recargar', async ({ page }) => {
    await page.goto(liveUrl());
    await expectLiveLoaded(page);

    await page.getByRole('combobox', { name: 'Grupo' }).click();
    await page.getByRole('option', { name: /Programación/ }).click();
    await expect(page).toHaveURL(new RegExp(`grupo=${GROUPS.basic}`));
    await page.getByRole('combobox', { name: 'Bloque' }).click();
    await page.getByRole('option', { name: 'Tema 2: Vectores' }).click();
    await expect(page).toHaveURL(new RegExp(`bloque=${BLOCKS.vectors}`));
    await studentTab(page, 'Han empezado').click();
    await expect(page).toHaveURL(/filtro=empezado/);

    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /1\.º DAW A\s*·\s*Tema 2: Vectores/,
    );
    await expect(studentTab(page, 'Han empezado')).toHaveAttribute('aria-selected', 'true');
  });

  test('cambiar de bloque conserva el nombre de la pestaña', async ({ page }) => {
    await openValidation(page);
    await expect(page).toHaveTitle('1.º DAW A · En vivo · TutorIA');
    await page.getByRole('combobox', { name: 'Bloque' }).click();
    await page.getByRole('option', { name: 'Tema 2: URL y peticiones' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Tema 2: URL y peticiones');
    await expect(page).toHaveTitle('1.º DAW A · En vivo · TutorIA');
  });

  test('«Parados y sin entrar» filtra la tabla por la URL sin mover la página', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 600 });
    await openValidation(page);
    await oneStuck(page);
    const tab = studentTab(page, 'Parados y sin entrar');
    await tab.scrollIntoViewIfNeeded();
    const scrolled = await page.evaluate(() => window.scrollY);

    await tab.click();
    await expect(page).toHaveURL(/filtro=parados/);
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('1 – 8 de 23')).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);

    await studentTab(page, 'Todos').click();
    await expect(page).not.toHaveURL(/filtro=/);
    await expect(page.getByText('1 – 8 de 24')).toBeVisible();
  });

  test('una parte del resumen y «Ver quiénes» filtran la tabla, y su chip lo quita', async ({
    page,
  }) => {
    await openValidation(page);
    // Three stuck students on the same test: «Para explicar a todos»
    const explain = page.getByText('Para explicar a todos');
    for (let tries = 0; tries < 8 && !(await explain.isVisible()); tries++) {
      await simulate(page, 'Atascar a un alumno');
    }
    await expect(explain).toBeVisible();

    await page.getByRole('button', { name: /^Ver quiénes fallan/ }).click();
    const chip = page.getByRole('button', { name: 'Quitar el filtro' });
    await expect(chip).toBeVisible();
    await expect(studentRows(page)).toHaveCount(3);
    await chip.click();
    await expect(chip).toHaveCount(0);

    const failing = page.getByRole('button', { name: /^\d+ con fallos en «/ }).first();
    const count = Number((await failing.textContent())?.match(/\d+/)?.[0]);
    await failing.click();
    await expect(chip).toBeVisible();
    await expect(studentRows(page)).toHaveCount(Math.min(count, 8));
    await chip.click();
    await expect(page.getByText('1 – 8 de 24')).toBeVisible();
  });

  test('la clase y la cola miden lo mismo y se desplazan por dentro, sin crecer', async ({
    page,
  }) => {
    await openValidation(page);
    for (let stuck = 0; stuck < 8; stuck++) {
      await simulate(page, 'Atascar a un alumno');
    }
    const queueBox = await queue(page).boundingBox();
    const classBox = await page.getByRole('region', { name: /^Dónde está la clase/ }).boundingBox();
    expect(queueBox?.height).toBe(classBox?.height);
    const list = queue(page).getByRole('list');
    const { scrollHeight, clientHeight } = await list.evaluate((element) => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    }));
    expect(scrollHeight).toBeGreaterThan(clientHeight);
  });

  test('a 1440 px las pestañas y el buscador van en una fila, y a 1024 el buscador baja', async ({
    page,
  }) => {
    const tabs = studentTabs(page);
    const search = page.getByRole('searchbox', { name: 'Buscar alumno' });
    const top = async (locator: typeof tabs) => (await locator.boundingBox())?.y ?? 0;

    await openValidation(page);
    await oneStuck(page);
    expect(Math.abs((await top(search)) - (await top(tabs)))).toBeLessThan(16);

    await page.setViewportSize({ width: 1024, height: 768 });
    await expect.poll(async () => (await top(search)) - (await top(tabs))).toBeGreaterThan(16);
  });

  test('la gráfica del ritmo crece con la clase simulada', async ({ page }) => {
    await page.clock.install();
    await openValidation(page);
    await oneStuck(page);
    // Only the minutes that are over count: the runs of this one are not there yet
    await expect(rhythm(page)).toContainText('La clase acaba de empezar');
    await expect(rhythm(page)).toContainText('0 ejecuciones');

    await simulate(page, 'Simular la clase');
    // Half a minute of simulated class at a time, until a complete minute has runs
    await expect
      .poll(async () => {
        await page.clock.runFor(SIMULATED_STRETCH_MS);
        return rhythm(page).textContent();
      })
      .not.toContain('0 ejecuciones');
    await simulate(page, 'Parar');
  });

  test('a 375 px, la página no se desplaza de lado, fuera de clase ni en clase', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openValidation(page);
    await expectNoPageScroll(page, 'fuera de clase', { vertical: false });
    await oneStuck(page);
    await expectNoPageScroll(page, 'en clase', { vertical: false });
  });
});

// «Dos bloques» of the simulator (4.1d): the panel follows the whole group or one block
test.describe('sesión en vivo con dos bloques', () => {
  test.use({ viewport: TABLE_VIEWPORT });

  test.beforeEach(async ({ page }) => {
    await repeatableRandom(page);
    await startAs(page, USERS.teacher);
  });

  test('la cola y la tabla tienen alumnos de los dos, cada uno con su bloque', async ({ page }) => {
    await page.goto(liveUrl(GROUPS.web, 'all'));
    await expectLiveLoaded(page);
    await simulate(page, 'Simular la clase', 'Dos bloques');
    for (let stuck = 0; stuck < 6; stuck++) {
      await simulate(page, 'Atascar a un alumno');
    }
    await simulate(page, 'Parar');

    await expect(queue(page)).toContainText('Tema 1: Validación de formularios');
    await expect(queue(page)).toContainText('Tema 2: URL y peticiones');
    await expect(studentsTable(page)).toContainText('Tema 2: URL y peticiones');
  });

  test('«Toda la clase» pone bloque=todos y lo conserva al recargar', async ({ page }) => {
    await openValidation(page);
    await page.getByRole('combobox', { name: 'Bloque' }).click();
    await page.getByRole('option', { name: /^Toda la clase/ }).click();
    await expect(page).toHaveURL(/bloque=todos/);
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Bloque' })).toContainText('Toda la clase');
  });

  test('sin bloque en la URL, abre el bloque de más de la mitad o «Toda la clase»', async ({
    page,
  }) => {
    const block = page.getByRole('combobox', { name: 'Bloque' });
    // One student working, in «Tema 2»: all of the session is there
    await page.goto(liveUrl(GROUPS.web, BLOCKS.requests));
    await expectLiveLoaded(page);
    await oneStuck(page);
    await page.goto(liveUrl(GROUPS.web));
    await expect(block).toContainText('Tema 2: URL y peticiones');

    // Another one in «Tema 1»: half and half, so no block has more than half
    await page.goto(liveUrl(GROUPS.web, BLOCKS.validation));
    await expectLiveLoaded(page);
    await simulate(page, 'Atascar a un alumno');
    await expect(queue(page).getByRole('link')).toHaveCount(2);
    await page.goto(liveUrl(GROUPS.web));
    await expect(block).toContainText('Toda la clase');
  });
});
