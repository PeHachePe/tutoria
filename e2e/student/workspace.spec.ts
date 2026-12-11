import { expect, test, type Page } from '@playwright/test';

import { STUDENT_PARAMS } from '../../src/app/core/app-paths';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { failNextRequest } from '../support/dev-toolbar';
import { expectNoPageScroll, VIEWPORTS } from '../support/layout';
import { SLOW_LATENCY, SLOW_START, startAs, USERS } from '../support/session';
import {
  ASSIGNMENTS,
  editor,
  exerciseCard,
  exercisePath,
  openExercise,
  writeCode,
} from '../support/workspace';

const PHONE = VIEWPORTS[0];
const LEAP_YEAR = 'Año bisiesto';

/** The tabs of the zones on phones. */
function zoneTab(page: Page, name: string) {
  return page.getByRole('tab', { name, exact: true });
}

// The layout of the workspace (ficha 03, steps 1.3 and 1.2b) with the simulated data
test.describe('pantalla de trabajo', () => {
  test('accesibilidad: pasa axe con datos en cada ancho', A11Y, async ({ page }) => {
    test.slow();
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    for (const { name, width, height } of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await expect(editor(page).or(zoneTab(page, 'Código'))).toBeVisible();
      await expectNoAxeViolations(page, `con datos, ${name}`);
      await expectNoPageScroll(page, `con datos, ${name}`);
    }
  });

  test('accesibilidad: pasa axe cargando', A11Y, async ({ page }) => {
    await startAs(page, USERS.student, { latency: SLOW_LATENCY });
    await page.goto(exercisePath(ASSIGNMENTS.notStarted));
    await expect(page.getByText('Cargando el ejercicio…')).toBeAttached(SLOW_START);
    await expectNoAxeViolations(page, 'cargando');
  });

  test(
    'accesibilidad: pasa axe sin acceso, con «Volver a los ejercicios»',
    A11Y,
    async ({ page }) => {
      await startAs(page, USERS.student);
      await page.goto(exercisePath(ASSIGNMENTS.hidden));
      await expect(page.getByText('No tienes acceso a este contenido')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
      await expectNoAxeViolations(page, 'sin acceso');
      await page
        .getByRole('main')
        .getByRole('link', { name: 'Volver a los ejercicios' })
        .last()
        .click();
      await expect(page).toHaveURL(/\/alumno$/);
    },
  );

  test(
    'accesibilidad: pasa axe con un error de red, y «Reintentar» lo carga',
    A11Y,
    async ({ page }) => {
      await startAs(page, USERS.student);
      await page.goto('/alumno');
      await page.getByRole('button', { name: /^Tema 5/ }).waitFor();
      await failNextRequest(page, 'Sin conexión');
      await exerciseCard(page, LEAP_YEAR).getByRole('link').click();
      await expect(page.getByRole('alert')).toContainText('No hay conexión');
      await expectNoAxeViolations(page, 'error');
      await page.getByRole('button', { name: 'Reintentar' }).click();
      await expect(page.getByRole('heading', { level: 1, name: LEAP_YEAR })).toBeVisible();
    },
  );

  test('abrir un ejercicio sin empezar crea el intento, nombra la pestaña y enfoca el h1', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    const card = exerciseCard(page, LEAP_YEAR);
    await expect(card).toContainText('Sin empezar');
    await card.getByRole('link', { name: `Empezar : ${LEAP_YEAR}` }).click();
    const heading = page.getByRole('heading', { level: 1, name: LEAP_YEAR });
    await expect(heading).toBeFocused();
    await expect(page).toHaveTitle(`${LEAP_YEAR} · TutorIA`);
    await expect(page.getByRole('main').getByText('En curso')).toBeVisible();

    // Back to the tab of its group (7.4n4)
    await page.getByRole('link', { name: 'Volver a los ejercicios' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/alumno\\?${STUDENT_PARAMS.group}=[\\w-]+$`));
    await expect(card).toContainText('En curso');
    await expect(card.getByRole('link', { name: `Continuar : ${LEAP_YEAR}` })).toBeVisible();
  });

  test('«Ejercicios» de la barra sigue resaltado, sin aria-current, y lleva al catálogo', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.submitted);
    const catalog = page.getByRole('banner').getByRole('link', { name: 'Ejercicios' });
    await expect(catalog).not.toHaveAttribute('aria-current', 'page');
    await catalog.click();
    await expect(page).toHaveURL(/\/alumno$/);
    await expect(catalog).toHaveAttribute('aria-current', 'page');
  });

  test('el enunciado se pliega y el código gana su sitio', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.submitted);
    const toggle = page.getByRole('button', { name: 'Enunciado' });
    const examples = page.getByRole('table');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(examples).toBeVisible();
    await expect(page.getByText('Y 2 comprobaciones ocultas')).toBeVisible();
    const before = (await editor(page).boundingBox())?.height ?? 0;

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(examples).toBeHidden();
    await expect(page.getByRole('separator', { name: 'Tamaño del enunciado' })).toHaveCount(0);
    await expect
      .poll(async () => (await editor(page).boundingBox())?.height)
      .toBeGreaterThan(before);

    await toggle.click();
    await expect(examples).toBeVisible();
  });

  test('en el móvil, las pestañas cambian de zona con el ratón y con las flechas', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.submitted);
    const exercise = zoneTab(page, 'Ejercicio');
    const code = zoneTab(page, 'Código');
    const tutor = zoneTab(page, 'Tutor');
    await expect(exercise).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('table')).toBeVisible();

    await code.click();
    await expect(code).toHaveAttribute('aria-selected', 'true');
    await expect(editor(page)).toBeVisible();
    await expect(page.getByRole('table')).toBeHidden();

    await code.focus();
    await page.keyboard.press('ArrowRight');
    await expect(tutor).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(tutor).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(exercise).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(exercise).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('table')).toBeVisible();
  });

  test('con el tutor flotante a 1600 px, los ejemplos van a la derecha del texto; fijo a 1280 px, debajo', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.submitted);
    const statement = page.getByRole('group', { name: 'Enunciado' }).getByRole('paragraph').first();
    const examples = page.getByRole('table');
    // Beside: the table starts where the text ends; below, it starts under it
    const examplesBeside = async () => {
      const [text, table] = [await statement.boundingBox(), await examples.boundingBox()];
      if (!text || !table) return null;
      return table.x >= text.x + text.width;
    };
    await page.getByRole('button', { name: 'Hacer flotante el tutor' }).click();
    await expect(page.getByRole('button', { name: 'Cerrar el tutor' })).toBeVisible();
    await expect.poll(examplesBeside).toBe(true);

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole('button', { name: 'Fijar el tutor a la derecha' }).click();
    await expect(page.getByRole('button', { name: 'Hacer flotante el tutor' })).toBeVisible();
    await expect.poll(examplesBeside).toBe(false);
  });

  test('a 375 px, la página no se desplaza de lado, tampoco con una línea de código muy larga', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await expectNoPageScroll(page, 'con datos');
    await zoneTab(page, 'Código').click();
    await writeCode(page, `function sum(numbers) { return ${'numbers[0] + '.repeat(40)}0; }\n`);
    await expectNoPageScroll(page, 'con una línea muy larga');
    await zoneTab(page, 'Tutor').click();
    await expectNoPageScroll(page, 'en la pestaña del tutor');
  });
});
