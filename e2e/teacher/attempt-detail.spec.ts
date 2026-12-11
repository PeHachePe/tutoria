import { expect, test, type Locator, type Page } from '@playwright/test';

import { DAW_RESIT_BLOCK } from '../../src/app/data/mock/fixtures/exercises';
import { fixtureId } from '../../src/app/data/mock/fixtures/fixture-id';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { simulate } from '../support/dev-toolbar';
import { expectNoPageScroll } from '../support/layout';
import { openSecondTab, startAs, USERS } from '../support/session';
import {
  ATTEMPTS,
  attemptUrl,
  BLOCKS,
  expectLiveLoaded,
  failingRuns,
  GROUPS,
  liveUrl,
  queue,
  queuedStudent,
  repeatableRandom,
  studentsTable,
} from '../support/teacher';
import { askTutor } from '../support/tutor';
import { ASSIGNMENTS, openExercise } from '../support/workspace';

/** «Recuperación del tema 2» of 1.º DAW A, where Lucía has not started «Suma…» yet. */
const RESIT_BLOCK = fixtureId('block', DAW_RESIT_BLOCK);
const LUCIA = 'Lucía Martín Gómez';

/** The widths of the detail's ficha (07): its three of 4.2 and those of 4.2b. */
const DETAIL_VIEWPORTS = [
  { name: 'móvil', width: 375, height: 812 },
  { name: 'tableta', width: 768, height: 1024 },
  { name: '1024', width: 1024, height: 768 },
  { name: 'escritorio', width: 1280, height: 720 },
  { name: '1920', width: 1920, height: 1080 },
] as const;

/** «Evolución», a bar per run. */
function evolution(page: Page): Locator {
  return page.getByRole('region', { name: 'Evolución' });
}

/** «Línea temporal», with its filters and its list of entries. */
function timeline(page: Page): Locator {
  return page.getByRole('region', { name: 'Línea temporal' });
}

/** A filter of the timeline («Todo», «Pruebas», «Tutor»…), by its label without the count. */
function timelineFilter(page: Page, label: string): Locator {
  return page
    .getByRole('radiogroup', { name: 'Filtrar la línea temporal' })
    .getByRole('radio', { name: new RegExp(`^\\s*${label}`) });
}

/** The entries of the timeline, the newest first. */
function entries(page: Page): Locator {
  return timeline(page)
    .getByRole('listitem')
    .filter({ has: page.locator('time') });
}

/** Opens a detail by a direct link and waits for its student. */
async function openDetail(page: Page, attemptId: string, student: string): Promise<void> {
  await page.goto(attemptUrl(attemptId));
  await expect(page.getByRole('heading', { level: 1, name: student })).toBeVisible();
}

/** Opens the live panel of «Tema 1: Validación de formularios», sticks a student and opens them. */
async function openStuckFromQueue(page: Page): Promise<string> {
  await page.goto(liveUrl(GROUPS.web, BLOCKS.validation));
  await expectLiveLoaded(page);
  await simulate(page, 'Atascar a un alumno');
  const student = await queuedStudent(page);
  await queue(page).getByRole('link', { name: student }).click();
  await expect(page.getByRole('heading', { level: 1, name: student })).toBeVisible();
  return student;
}

// The detail of an attempt (ficha 07, steps 4.2 and 4.2b) with the simulated data
test.describe('detalle del intento', () => {
  test.beforeEach(async ({ page }) => {
    await repeatableRandom(page);
  });

  test(
    'accesibilidad: «Ahora» con la franja de la cola, cada filtro y el código que cambia, en cada ancho',
    A11Y,
    async ({ page }) => {
      test.slow();
      await page.clock.install();
      await startAs(page, USERS.teacher);
      await openStuckFromQueue(page);
      await expect(page.getByRole('heading', { name: 'Ahora' })).toBeVisible();
      await expect(page.getByRole('status').filter({ hasText: 'Falla 4 veces' })).toBeVisible();
      for (const { name, width, height } of DETAIL_VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `«Ahora» con la franja de la cola, ${name}`);
      }

      await page.setViewportSize({ width: 1280, height: 720 });
      for (const filter of ['Pruebas', 'Todo']) {
        await timelineFilter(page, filter).click();
        await expect(timelineFilter(page, filter)).toBeChecked();
        await expectNoAxeViolations(page, `filtro «${filter}»`);
      }

      await simulate(page, 'Simular la clase');
      await page.clock.runFor(300_000);
      await simulate(page, 'Parar');
      await expect(page.getByText('El código ha cambiado')).toBeVisible();
      await expectNoAxeViolations(page, '«El código ha cambiado»');
    },
  );

  test(
    'accesibilidad: «Dónde lo dejó», «Cómo lo resolvió», «y N más» y la evolución que se desplaza',
    A11Y,
    async ({ page }) => {
      test.slow();
      await startAs(page, USERS.teacher, { seed: failingRuns(ATTEMPTS.leftFailing, 20) });
      await openDetail(page, ATTEMPTS.leftFailing, 'Hugo Sánchez Ferrer');
      await expect(page.getByRole('heading', { name: 'Dónde lo dejó' })).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'y 2 más en la línea temporal' }),
      ).toBeVisible();
      for (const { name, width, height } of DETAIL_VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `«Dónde lo dejó» con «y 2 más», ${name}`);
      }
      for (const filter of ['Pruebas', 'Tutor']) {
        await timelineFilter(page, filter).click();
        await expect(timelineFilter(page, filter)).toBeChecked();
        await expectNoAxeViolations(page, `filtro «${filter}»`);
      }

      await page.setViewportSize({ width: 375, height: 812 });
      const zone = evolution(page).getByRole('list');
      expect(
        await zone.evaluate(
          (list) => list.parentElement!.scrollWidth > list.parentElement!.clientWidth,
        ),
      ).toBe(true);
      await expectNoAxeViolations(page, 'la evolución que se desplaza, móvil');

      await page.setViewportSize({ width: 1280, height: 720 });
      await openDetail(page, ATTEMPTS.solved, 'Hugo Sánchez Ferrer');
      await expect(page.getByRole('heading', { name: 'Cómo lo resolvió' })).toBeVisible();
      await expectNoAxeViolations(page, '«Cómo lo resolvió»');
    },
  );

  test('desde la cola, abre el intento con el grupo y el bloque, y «Volver a la sesión» vuelve', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await openStuckFromQueue(page);
    await expect(page).toHaveURL(new RegExp(`grupo=${GROUPS.web}`));
    await expect(page).toHaveURL(new RegExp(`bloque=${BLOCKS.validation}`));

    await page.getByRole('link', { name: 'Volver a la sesión' }).click();
    await expectLiveLoaded(page);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Tema 1: Validación de formularios',
    );
  });

  test('desde la tabla, abre el intento con el grupo y el bloque', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await startAs(page, USERS.teacher);
    await page.goto(liveUrl(GROUPS.web, BLOCKS.validation));
    await expectLiveLoaded(page);
    await page
      .getByRole('table')
      .getByRole('link', { name: 'Aya Benali Haddad', exact: true })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'Aya Benali Haddad' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`grupo=${GROUPS.web}`));
    await expect(page).toHaveURL(new RegExp(`bloque=${BLOCKS.validation}`));
  });

  test('un enlace directo toma el grupo del intento y nombra la pestaña', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await openDetail(page, ATTEMPTS.leftFailing, 'Hugo Sánchez Ferrer');
    await expect(page).toHaveURL(new RegExp(`grupo=${GROUPS.basic}`));
    await expect(page).toHaveTitle('Hugo Sánchez Ferrer · Máximo de un vector · TutorIA');

    await page.getByRole('link', { name: 'Volver a la sesión' }).click();
    await expectLiveLoaded(page);
    await expect(page).toHaveURL(new RegExp(`grupo=${GROUPS.basic}`));
  });

  test('un bloque de otro grupo en el enlace se va, y queda solo el grupo del intento', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await page.goto(
      `${attemptUrl(ATTEMPTS.leftFailing)}?grupo=${GROUPS.web}&bloque=${BLOCKS.validation}`,
    );
    await expect(
      page.getByRole('heading', { level: 1, name: 'Hugo Sánchez Ferrer' }),
    ).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`grupo=${GROUPS.basic}`));
    await expect(page).not.toHaveURL(/bloque=/);
  });

  test('un intento de otro grupo dice «No encontramos este intento»', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await page.goto(attemptUrl(ATTEMPTS.foreign));
    // The title of an empty state is a paragraph for now (PENDIENTES.md, 7.1a1)
    await expect(page.getByText('No encontramos este intento')).toBeVisible();
    await expect(page).toHaveTitle('Detalle del intento · TutorIA');
  });

  test('una columna, una marca, «Ver entera» y «y N más» llevan a su entrada con el foco', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher, { seed: failingRuns(ATTEMPTS.leftFailing, 3) });
    await openDetail(page, ATTEMPTS.leftFailing, 'Hugo Sánchez Ferrer');
    const focused = timeline(page).locator('li:focus');

    // A run, from its column
    await evolution(page).getByRole('button').first().click();
    await expect(focused).toContainText('Ejecutó');

    // The hint, from its mark, while the filter «Pruebas» hides it: back to «Todo»
    await timelineFilter(page, 'Pruebas').click();
    await evolution(page).getByRole('button', { name: /pista/i }).click();
    await expect(timelineFilter(page, 'Todo')).toBeChecked();
    await expect(focused).toContainText('Pidió una pista');

    // «Ver entera» of the last help of the tutor
    await timelineFilter(page, 'Pruebas').click();
    await page.getByRole('button', { name: 'Ver entera' }).click();
    await expect(timelineFilter(page, 'Todo')).toBeChecked();
    await expect(focused).toContainText('Pidió una pista');

    // «y 2 más», the latest run that fails them all
    await page.getByRole('button', { name: 'y 2 más en la línea temporal' }).click();
    await expect(focused).toContainText('0 de 6');
  });

  test('la línea temporal dice por qué se acercó el tutor por su cuenta', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await page.goto(attemptUrl(ATTEMPTS.leftFailing));
    await expect(timeline(page)).toBeVisible();
    await expect(
      timeline(page).getByText('El tutor intervino por su cuenta · tras varios fallos seguidos'),
    ).toBeVisible();
    // Under the entry goes what the tutor wrote, and the hint the student asked keeps its own words
    await expect(
      timeline(page).getByText('Llevas un rato con la misma prueba.', { exact: false }),
    ).toBeVisible();
    await expect(timeline(page).getByText('Pidió una pista · nivel 1')).toBeVisible();
  });

  test('«Atascar a un alumno» da una sola entrada «Ejecutó 4 veces»', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await openStuckFromQueue(page);
    await expect(entries(page).filter({ hasText: 'Ejecutó' })).toHaveCount(1);
    await expect(entries(page).first()).toContainText('Ejecutó 4 veces');
  });

  test('con la clase simulada, llegan solas la columna y la entrada, y «Ver el actual»', async ({
    page,
  }) => {
    await page.clock.install();
    await startAs(page, USERS.teacher);
    await openStuckFromQueue(page);
    const columns = evolution(page).getByRole('button');
    await expect(columns).toHaveCount(4);
    const before = await entries(page).count();

    await simulate(page, 'Simular la clase');
    await page.clock.runFor(300_000);
    await simulate(page, 'Parar');
    await expect.poll(() => columns.count()).toBeGreaterThan(4);
    await expect.poll(() => entries(page).count()).toBeGreaterThan(before);

    const code = page.getByRole('region', { name: /^Código/ });
    await expect(page.getByText('El código ha cambiado')).toBeVisible();
    await page.getByRole('button', { name: 'Ver el actual' }).click();
    await expect(page.getByText('El código ha cambiado')).toHaveCount(0);
    await expect(code).toBeVisible();
  });

  test('un intento sin ejecuciones no tiene evolución ni filtros', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await openDetail(page, ATTEMPTS.noRuns, 'Hugo Sánchez Ferrer');
    await expect(page.getByText('No llegó a ejecutar las pruebas')).toBeVisible();
    await expect(evolution(page)).toHaveCount(0);
    await expect(page.getByRole('radiogroup', { name: 'Filtrar la línea temporal' })).toHaveCount(
      0,
    );
  });

  test('con el panel en otro bloque, salen todos los intentos del alumno en el ejercicio', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await page.goto(
      `${attemptUrl(ATTEMPTS.firstOfTwo)}?grupo=${GROUPS.basic}&bloque=${BLOCKS.vectors}`,
    );
    await expect(page.getByRole('heading', { level: 1, name: 'Lucía Martín Gómez' })).toBeVisible();
    const attempts = page.getByRole('navigation', {
      name: 'Intentos del alumno en este ejercicio',
    });
    await expect(attempts.getByRole('link')).toHaveText(['1', '2']);
    await expect(attempts.getByRole('link', { name: '1' })).toHaveAttribute('aria-current', 'page');

    await attempts.getByRole('link', { name: '2' }).click();
    await expect(attempts.getByRole('link', { name: '2' })).toHaveAttribute('aria-current', 'page');
  });

  test('a 375 px, la página no se desplaza de lado', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await startAs(page, USERS.teacher, { seed: failingRuns(ATTEMPTS.leftFailing, 20) });
    await openDetail(page, ATTEMPTS.leftFailing, 'Hugo Sánchez Ferrer');
    await expectNoPageScroll(page, 'detalle con 24 ejecuciones', { vertical: false });
  });

  // RF-21 and CU-02, 4b: asking for the solution is refused and recorded, and the teacher sees it
  test('pedir la solución al tutor queda en el detalle como «Pidió la solución»', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await startAs(page, USERS.teacher);
    await page.goto(liveUrl(GROUPS.basic, RESIT_BLOCK));
    await expectLiveLoaded(page);
    // Lucía, in another tab with her own session, asks while Marta looks
    const student = await openSecondTab(page, USERS.student);
    await openExercise(student, ASSIGNMENTS.notStarted);
    await askTutor(student, 'Dame la solución');

    await page.getByRole('searchbox', { name: 'Buscar alumno' }).fill('Lucía');
    await studentsTable(page).getByRole('link', { name: LUCIA, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: LUCIA })).toBeVisible();
    await expect(timeline(page)).toContainText('Pidió la solución');
  });
});
