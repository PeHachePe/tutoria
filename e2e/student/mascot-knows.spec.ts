import { expect, test, type Locator, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { runScreenTool } from '../support/dev-toolbar';
import { startAs, USERS } from '../support/session';
import { askTutor, conversation, tutorToggle } from '../support/tutor';
import { ASSIGNMENTS, openExercise } from '../support/workspace';

const DEADLINES = '¿Cuándo tengo que entregar?';
const QUOTA = '¿Cuántas preguntas me quedan?';
const TEACHER = '¿Quién es mi profe?';
const LEFT_TO_DO = '¿Qué me queda por hacer?';

/** Opens the catalog with the general conversation of the mascot open. */
async function openMascot(page: Page): Promise<void> {
  await page.goto(APP_PATHS.student.catalog);
  await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
  await tutorToggle(page).click();
}

/** The drawing of an answer (a figure with its title), by its title. */
function figure(page: Page, title: string): Locator {
  return conversation(page).getByRole('figure', { name: title });
}

/** The row of an exercise in the table of dates. */
function dateRow(page: Page, title: string): Locator {
  return figure(page, 'Tus fechas de entrega').getByRole('row').filter({ hasText: title });
}

// What the mascot knows of the student (step 7.4k4a, D-144 and D-147) and what it shows (step
// 7.4k4b, D-149), with the simulated tutor
test.describe('la mascota que te conoce', () => {
  test.beforeEach(async ({ page }) => startAs(page, USERS.student));

  test.describe('lo que sabe', () => {
    test('«¿Cuándo tengo que entregar?» responde con sus fechas y dice qué ha consultado', async ({
      page,
    }) => {
      await openMascot(page);

      await askTutor(page, DEADLINES);

      await expect(conversation(page)).toContainText(
        'ya está fuera de plazo: entrégalo cuanto antes',
      );
      await expect(
        conversation(page).getByText('Ha consultado tus fechas de entrega'),
      ).toBeVisible();
      await expect(dateRow(page, 'Buscar la primera aparición de un valor')).toContainText(
        'Vencida',
      );
    });

    test('«¿Cuántas preguntas me quedan?» responde con las de hoy', async ({ page }) => {
      await openMascot(page);

      await askTutor(page, QUOTA);

      await expect(
        conversation(page).getByText(/^Hoy te quedan \d+ preguntas de \d+\.$/),
      ).toBeVisible();
      await expect(
        conversation(page).getByText('Ha consultado las preguntas que te quedan'),
      ).toBeVisible();
    });

    test('«¿Quién es mi profe?» responde con sus docentes y dice qué ha consultado', async ({
      page,
    }) => {
      await openMascot(page);

      await askTutor(page, TEACHER);

      await expect(conversation(page)).toContainText(
        'Tus docentes: Marta Ibáñez Soler (Desarrollo web en entorno cliente)',
      );
      await expect(
        conversation(page).getByText('Ha consultado tu cuenta y tus grupos'),
      ).toBeVisible();
    });

    test('dentro de un ejercicio, el tutor de su intento responde las mismas consultas', async ({
      page,
    }) => {
      await openExercise(page, ASSIGNMENTS.notStarted);

      for (const [question, consulted] of [
        [DEADLINES, 'Ha consultado tus fechas de entrega'],
        [QUOTA, 'Ha consultado las preguntas que te quedan'],
        [TEACHER, 'Ha consultado tu cuenta y tus grupos'],
      ]) {
        await askTutor(page, question);
        await expect(conversation(page).getByText(consulted)).toBeVisible();
      }
    });

    test('«openExercise» con dificultad media y asignatura abre uno de esa asignatura y dificultad, por WebMCP', async ({
      page,
    }) => {
      await page.goto(APP_PATHS.student.catalog);
      await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();

      const answer = await runScreenTool(page, 'openExercise', {
        difficulty: 'medium',
        subject: 'Entorno cliente',
      });

      expect(JSON.parse(answer)).toEqual({ opened: 'Contraseña segura' });
      await expect(page).toHaveURL(/\/alumno\/ejercicio\//);
      await expect(
        page.getByRole('heading', { level: 1, name: 'Contraseña segura' }),
      ).toBeVisible();
      await expect(page.getByText('Media')).toBeVisible();
      await expect(page.getByText('Desarrollo web en entorno cliente').first()).toBeVisible();
    });

    test('«openExercise» sin ningún ejercicio que encaje lo dice y se queda donde está', async ({
      page,
    }) => {
      await page.goto(APP_PATHS.student.catalog);
      await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();

      const answer = await runScreenTool(page, 'openExercise', {
        text: 'zzzz',
        subject: 'Entorno cliente',
      });

      expect(JSON.parse(answer)).toMatchObject({ opened: null });
      expect(answer).toContain('zzzz');
      await expect(page).toHaveURL(APP_PATHS.student.catalog);
    });

    test('«practicar if» encuentra el ejercicio de condicionales', async ({ page }) => {
      await openMascot(page);

      await askTutor(page, 'practicar if');

      await expect(conversation(page).getByText(/^He encontrado «/)).toBeVisible();
      await conversation(page).getByRole('button', { name: 'Abrir el ejercicio' }).click();
      await expect(page).toHaveURL(/\/alumno\/ejercicio\//);
      await expect(page.getByRole('heading', { level: 1, name: 'Año bisiesto' })).toBeVisible();
    });
  });

  test.describe('lo que enseña', () => {
    test('«¿Cuántos me quedan?» enseña la tarjeta del progreso y las respuestas sugeridas, sin «Otra respuesta»', async ({
      page,
    }) => {
      await openMascot(page);

      await askTutor(page, LEFT_TO_DO);

      const card = figure(page, 'Tu progreso');
      await expect(card).toContainText('9 de 32 superados');
      await expect(card).toContainText('Listos para entregar');
      await expect(card.getByRole('list', { name: 'Por asignatura' })).toBeVisible();
      const suggested = conversation(page).getByRole('list', { name: 'Respuestas sugeridas' });
      await expect(suggested.getByRole('button')).toHaveText(['Ponme el siguiente', DEADLINES]);
      await expect(page.getByRole('button', { name: 'Otra respuesta' })).toHaveCount(0);
    });

    test('pulsar una respuesta sugerida la envía y dibuja la tabla de fechas', async ({ page }) => {
      await openMascot(page);
      await askTutor(page, LEFT_TO_DO);

      await conversation(page)
        .getByRole('list', { name: 'Respuestas sugeridas' })
        .getByRole('button', { name: DEADLINES })
        .click();

      const table = figure(page, 'Tus fechas de entrega').getByRole('table', {
        name: 'Tus fechas de entrega',
      });
      await expect(table).toBeVisible();
      await expect(table.getByRole('columnheader')).toHaveText([
        'Ejercicio',
        'Plazo',
        'Entrega',
        'Asignatura',
      ]);
      // The question went as the student's, with the other suggestions gone with it
      await expect(conversation(page).getByText(DEADLINES, { exact: true })).toBeVisible();
      await expect(
        conversation(page).getByRole('list', { name: 'Respuestas sugeridas' }),
      ).toHaveCount(0);
    });

    test('«Mi progreso en anillo» y una gráfica de barras se leen en su lista, con cada cifra separada', async ({
      page,
    }) => {
      await openMascot(page);

      await askTutor(page, 'Mi progreso en anillo');
      const ring = figure(page, 'Tu progreso').last();
      await expect(ring.getByRole('listitem')).toHaveText([
        'Entregados: 8, 25 %',
        'Listos para entregar: 1, 3 %',
        'Sin empezar: 23, 72 %',
      ]);

      await askTutor(page, 'Mis dificultades por tema en barras');
      const bars = figure(page, 'Veces que has ejecutado las pruebas, por tema');
      await expect(bars.getByRole('listitem').first()).toContainText('Vectores: 5');
    });

    test('en el panel estrecho, la tabla se desplaza dentro de su recuadro y no ensancha la conversación', async ({
      page,
    }) => {
      await openMascot(page);
      await askTutor(page, DEADLINES);

      const area = figure(page, 'Tus fechas de entrega').getByRole('region', {
        name: 'Tus fechas de entrega',
      });
      const { scrolls, wide } = await area.evaluate((element) => ({
        scrolls: element.scrollWidth > element.clientWidth,
        wide:
          (element.closest('[role=group]') as HTMLElement).scrollWidth >
          (element.closest('[role=group]') as HTMLElement).clientWidth,
      }));
      expect(scrolls).toBe(true);
      expect(wide).toBe(false);
      await area.focus();
      await expect(area).toBeFocused();
    });

    test(
      'accesibilidad: pasa axe con la tarjeta, una gráfica y la tabla',
      A11Y,
      async ({ page }) => {
        test.slow();
        await openMascot(page);
        await askTutor(page, LEFT_TO_DO);
        await expectNoAxeViolations(page, 'tarjeta del progreso con respuestas sugeridas');

        await askTutor(page, 'Mis dificultades por tema en barras');
        await expectNoAxeViolations(page, 'gráfica de barras');

        await askTutor(page, 'Mi progreso en anillo');
        await expectNoAxeViolations(page, 'anillo');

        await askTutor(page, DEADLINES);
        await expectNoAxeViolations(page, 'tabla de fechas');
      },
    );
  });
});
