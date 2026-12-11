import { expect, test, type Locator, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { signInAs, signOut } from '../support/admin';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { simulate } from '../support/dev-toolbar';
import { startAs, USERS } from '../support/session';
import {
  BLOCKS,
  blocksUrl,
  EXERCISES,
  exerciseUrl,
  expectLiveLoaded,
  GROUPS,
  liveUrl,
  queuedStudent,
  repeatableRandom,
} from '../support/teacher';
import { askTutor, conversation, questionField, tutorToggle } from '../support/tutor';

const PASSWORD = 'tutoria';
const MARTA = 'marta.ibanez@tutoria.test';
const LUCIA = 'lucia.martin@tutoria.test';
const HELP_NOW = '¿Quién necesita ayuda ahora?';

/** The screens of the teacher's area where the mascot is, with a heading each shows. */
const TEACHER_SCREENS = [
  ['En vivo', APP_PATHS.teacher.live],
  ['Histórico', APP_PATHS.teacher.history],
  ['Bloques', APP_PATHS.teacher.blocks],
  ['el banco de ejercicios', APP_PATHS.teacher.exercises],
  ['Grupos', APP_PATHS.teacher.groups],
] as const;

/** Puts a student in the queue of the live panel and returns who, with the panel open. */
async function stuckStudent(page: Page): Promise<string> {
  await page.goto(liveUrl(GROUPS.web, BLOCKS.validation));
  await expectLiveLoaded(page);
  await simulate(page, 'Atascar a un alumno');
  return queuedStudent(page);
}

/** Opens the mascot and asks its first suggestion, and waits for the answer. */
async function askWhoNeedsHelp(page: Page): Promise<void> {
  await tutorToggle(page).click();
  await page.getByRole('button', { name: HELP_NOW }).click();
  await expect(conversation(page)).toContainText('Ha consultado quién necesita ayuda');
}

/** Whether two boxes on the page overlap. */
async function overlap(a: Locator, b: Locator): Promise<boolean> {
  const [first, second] = [await a.boundingBox(), await b.boundingBox()];
  if (!first || !second) throw new Error('Falta una de las dos cajas');
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}

// The mascot of the teacher (step 7.4o1, D-174), with the simulated data and its simulated answers
test.describe('mascota del docente', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await repeatableRandom(page);
  });

  for (const [name, path] of TEACHER_SCREENS) {
    test(`sale en ${name} para el docente y no para la administración`, async ({ page }) => {
      await startAs(page, USERS.teacher);
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(tutorToggle(page)).toBeVisible();

      await page.getByRole('button', { name: 'Menú de usuario' }).click();
      await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
      await expect(page).toHaveURL(APP_PATHS.login);
      await signInAs(page, 'admin@tutoria.test', PASSWORD);
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(tutorToggle(page)).toHaveCount(0);
    });
  }

  test('«¿Quién necesita ayuda ahora?» nombra a quien está en la cola y su botón abre la ficha', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    const student = await stuckStudent(page);
    await askWhoNeedsHelp(page);

    await expect(conversation(page)).toContainText(`Necesitan ayuda: ${student}`);
    await expect(conversation(page)).not.toContainText('Alumno 1');
    await conversation(page)
      .getByRole('button', { name: `Abrir la ficha de ${student}` })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: student })).toBeVisible();
    await expect(page).toHaveURL(/\/docente\/alumnos\//);
  });

  test('la conversación sigue al recargar y no tras cerrar la sesión, y la alumna que entra tiene la suya', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await stuckStudent(page);
    await askWhoNeedsHelp(page);

    await page.reload();
    await expectLiveLoaded(page);
    await tutorToggle(page).click();
    await expect(conversation(page)).toContainText(HELP_NOW);
    await expect(conversation(page)).toContainText('Necesitan ayuda: ');

    await signOut(page);
    await signInAs(page, LUCIA, PASSWORD);
    // Lucía has not seen the notice on her registered data yet: it covers her catalog first
    await page
      .getByRole('dialog', { name: 'Antes de empezar: tus datos' })
      .getByRole('button', { name: 'Entendido' })
      .click();
    await page.getByRole('button', { name: 'Saltar la bienvenida' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
    await tutorToggle(page).click();
    await expect(conversation(page)).not.toContainText(HELP_NOW);
    await expect(conversation(page)).not.toContainText('Necesitan ayuda');
    await askTutor(page, '¿Qué me queda por hacer?');

    await signOut(page);
    await signInAs(page, MARTA, PASSWORD);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await tutorToggle(page).click();
    // Her greeting offers the question again as a suggestion: what is gone is the answer
    await expect(conversation(page)).not.toContainText('Necesitan ayuda: ');
    await expect(conversation(page)).not.toContainText('¿Qué me queda por hacer?');
  });

  test('en Bloques, «asigna …» abre «¿Asignar este ejercicio?» y la conversación anota lo que se decidió', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await page.goto(blocksUrl(GROUPS.web));
    await expect(page.getByRole('list', { name: 'Bloques del grupo' })).toBeVisible();
    await tutorToggle(page).click();
    await askTutor(page, 'asigna Convertir un título en slug al tema 1');
    await conversation(page)
      .getByRole('button', { name: /^Asignar «Convertir/ })
      .click();
    const dialog = page.getByRole('dialog', { name: '¿Asignar este ejercicio?' });
    await expect(dialog).toContainText('Un asistente pide añadir «Convertir un título en slug»');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(conversation(page)).toContainText('Sin asignar: no ha cambiado nada');

    // The button of an answer is spent once it was used: the teacher asks again
    await askTutor(page, 'asigna Convertir un título en slug al tema 1');
    await conversation(page)
      .getByRole('button', { name: /^Asignar «Convertir/ })
      .last()
      .click();
    await page
      .getByRole('dialog', { name: '¿Asignar este ejercicio?' })
      .getByRole('button', { name: 'Asignar' })
      .click();
    await expect(conversation(page)).toContainText('asignado a');
    await expect(conversation(page)).toContainText('Convertir un título en slug');
  });

  test('«Nuevo bloque», «Nuevo ejercicio» y la barra de guardar quedan por encima de la mascota', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await page.goto(blocksUrl(GROUPS.web));
    const toggle = tutorToggle(page);
    await expect(toggle).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nuevo bloque' })).toBeVisible();
    expect(await overlap(page.getByRole('button', { name: 'Nuevo bloque' }), toggle)).toBe(false);

    await page.goto(APP_PATHS.teacher.exercises);
    await expect(page.getByRole('link', { name: 'Nuevo ejercicio' })).toBeVisible();
    expect(await overlap(page.getByRole('link', { name: 'Nuevo ejercicio' }), toggle)).toBe(false);

    await page.goto(exerciseUrl(EXERCISES.started));
    const save = page.getByRole('button', { name: 'Guardar' });
    await expect(save).toBeVisible();
    expect(await overlap(save, toggle)).toBe(false);
  });

  test('accesibilidad: pasa axe con la mascota plegada y abierta', A11Y, async ({ page }) => {
    test.slow();
    await startAs(page, USERS.teacher);
    await stuckStudent(page);
    await expect(tutorToggle(page)).toBeVisible();
    await expectNoAxeViolations(page, 'mascota del docente plegada');

    await askWhoNeedsHelp(page);
    await expect(questionField(page)).toBeVisible();
    await expectNoAxeViolations(page, 'mascota del docente abierta con una respuesta');
  });
});
