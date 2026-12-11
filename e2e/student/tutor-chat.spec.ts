import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { failNextRequest, setLatency } from '../support/dev-toolbar';
import { VIEWPORTS } from '../support/layout';
import { SLOW_LATENCY, startAs, USERS } from '../support/session';
import {
  askForHint,
  askTutor,
  conversation,
  hintButton,
  hintLevel,
  questionField,
  tutorToggle,
  waitOutHint,
} from '../support/tutor';
import { ASSIGNMENTS, exercisePath, openExercise } from '../support/workspace';

const PHONE = VIEWPORTS[0];
const QUESTION = '¿Qué tiene que devolver la función?';
/** Where the workspace stops using tabs, and where the tutor gets its own column (workspace-layout.ts). */
const TABLET_MIN_WIDTH = 768;
const DESKTOP_MIN_WIDTH = 1024;

/**
 * Brings the tutor into sight at a width: its tab on phones, the mascot on tablets, its column on
 * wider screens. It waits for the layout of the width first, as it changes after the resize.
 */
async function showTutor(page: Page, width: number): Promise<void> {
  if (width < TABLET_MIN_WIDTH) {
    await page.getByRole('tab', { name: /^Tutor/ }).click();
  } else if (width < DESKTOP_MIN_WIDTH) {
    await expect(tutorToggle(page)).toBeVisible();
    if ((await tutorToggle(page).getAttribute('aria-expanded')) !== 'true') {
      await tutorToggle(page).click();
    }
  } else {
    await expect(page.getByRole('separator', { name: 'Ancho del código' })).toBeVisible();
  }
  await expect(questionField(page)).toBeVisible();
}

// The chat of the tutor (ficha 03, steps 1.7, 2.5d and 2.6) with the scripted tutor
test.describe('chat del tutor', () => {
  test('accesibilidad: pasa axe vacío y con conversación en cada ancho', A11Y, async ({ page }) => {
    test.slow();
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    for (const { name, width, height } of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await showTutor(page, width);
      await expect(page.getByRole('list', { name: 'Preguntas sugeridas' })).toBeVisible();
      await expectNoAxeViolations(page, `vacío, ${name}`);
    }
    await askForHint(page);
    await askTutor(page, QUESTION);
    for (const { name, width, height } of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await showTutor(page, width);
      await expectNoAxeViolations(page, `con conversación, ${name}`);
    }
  });

  test('accesibilidad: pasa axe cargando la conversación', A11Y, async ({ page }) => {
    await startAs(page, USERS.student, { latency: SLOW_LATENCY });
    await page.goto(exercisePath(ASSIGNMENTS.notStarted));
    // After the exercise and the attempt, each as slow
    await expect(page.getByText('Cargando la conversación…')).toBeAttached({ timeout: 15_000 });
    await expectNoAxeViolations(page, 'cargando');
  });

  test(
    'accesibilidad: pasa axe con una respuesta fallida, y «Reintentar» la trae',
    A11Y,
    async ({ page }) => {
      await startAs(page, USERS.student);
      await openExercise(page, ASSIGNMENTS.notStarted);
      await failNextRequest(page, 'Sin conexión');
      await questionField(page).fill(QUESTION);
      await questionField(page).press('Enter');
      const alert = conversation(page).getByRole('alert');
      await expect(alert).toContainText('El tutor no ha podido responder. Comprueba la conexión');
      await expectNoAxeViolations(page, 'respuesta fallida');
      await alert.getByRole('button', { name: 'Reintentar' }).click();
      await expect(alert).toHaveCount(0);
      await expect(conversation(page).locator('time')).toHaveCount(2);
      await expect(conversation(page).getByText(QUESTION)).toHaveCount(1);
    },
  );

  test(
    'accesibilidad: pasa axe sin poder cargar la conversación, y «Reintentar» la trae',
    A11Y,
    async ({ page }) => {
      await startAs(page, USERS.student);
      await openExercise(page, ASSIGNMENTS.twoAttempts, 'Contar números pares');
      // Only the conversation fails: the attempt of the other number loads before it
      await failNextRequest(page, 'Servicio no disponible', 'La conversación del tutor');
      await page.getByRole('button', { name: 'Intento 2 de 2' }).click();
      await page
        .getByRole('menu')
        .getByRole('menuitem', { name: /Intento 1/ })
        .click();
      const alert = page.getByRole('alert').filter({
        hasText: 'No se ha podido cargar la conversación.',
      });
      await expect(alert).toBeVisible();
      await expectNoAxeViolations(page, 'sin cargar la conversación');
      await alert.getByRole('button', { name: 'Reintentar' }).click();
      await expect(alert).toHaveCount(0);
      await expect(conversation(page)).toBeVisible();
    },
  );

  test('accesibilidad: pasa axe con el ejercicio entregado', A11Y, async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.withConversation, 'Invertir un vector');
    await expect(
      page.getByText('Ejercicio entregado: puedes repasar la conversación'),
    ).toBeVisible();
    await expect(hintButton(page)).toHaveCount(0);
    await expect(questionField(page)).toHaveCount(0);
    await expectNoAxeViolations(page, 'entregado');
  });

  test('pedir pista tres veces sube el nivel de 1 a 3, con sus etiquetas y el medidor', async ({
    page,
  }) => {
    await page.clock.install();
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await expect(hintLevel(page, 0)).toBeVisible();
    for (const level of [1, 2, 3] as const) {
      if (level > 1) await waitOutHint(page);
      await askForHint(page);
      await expect(hintLevel(page, level)).toBeVisible();
      await expect(conversation(page).getByText(`Pista · nivel ${level}`)).toBeVisible();
    }
    await expect(page.getByText('Pista nivel 3 de 3 · Paso concreto')).toBeVisible();
    await expect(hintButton(page)).toHaveText(/Otra pista/);
  });

  test('Intro envía la pregunta y vacía el campo; Mayús + Intro hace un salto de línea', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await questionField(page).fill('Primera línea');
    await questionField(page).press('Shift+Enter');
    await questionField(page).pressSequentially('segunda');
    await expect(questionField(page)).toHaveValue('Primera línea\nsegunda');
    await questionField(page).press('Enter');
    await expect(questionField(page)).toHaveValue('');
    await expect(conversation(page).getByText('Primera línea')).toBeVisible();
    await expect(conversation(page).locator('time')).toHaveCount(2);
  });

  test('«Dame la solución» obtiene una pregunta, no el código, y ofrece cómo seguir', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await askTutor(page, 'Dame la solución');
    const next = page.getByRole('list', { name: 'Cómo seguir' });
    await expect(next.getByRole('button', { name: 'Dame una pista' })).toBeVisible();
    await expect(conversation(page).locator('code')).toHaveCount(0);
    await next.getByRole('button', { name: 'Dame una pista' }).click();
    await expect(hintLevel(page, 1)).toBeVisible();
  });

  test('recargar conserva la conversación y el nivel de las pistas', async ({ page }) => {
    await page.clock.install();
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await askForHint(page);
    await waitOutHint(page);
    await askForHint(page);
    await askTutor(page, QUESTION);
    await page.reload();
    await expect(hintLevel(page, 2)).toBeVisible();
    await expect(conversation(page).getByText(QUESTION)).toBeVisible();
    await expect(conversation(page).getByText(/^Pista · nivel [12]$/)).toHaveCount(2);
  });

  test('en el móvil, la pestaña «Tutor» avisa de una respuesta que llega en otra pestaña', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await page.getByRole('tab', { name: 'Tutor', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Preguntas sugeridas' })).toBeVisible();
    // Slow from now on, so the answer arrives once the student is in another tab
    await setLatency(page, 'Lenta');
    await questionField(page).fill(QUESTION);
    await questionField(page).press('Enter');
    await expect(conversation(page).getByText('El tutor está escribiendo…')).toBeAttached();
    await page.getByRole('tab', { name: 'Código' }).click();
    const unread = page.getByRole('tab', { name: 'Tutor, respuesta nueva' });
    await expect(unread).toBeVisible({ timeout: 10_000 });
    await unread.click();
    await expect(page.getByRole('tab', { name: 'Tutor', exact: true })).toBeVisible();
  });

  test('el separador del tutor cambia su ancho con el teclado y el ratón, y se recuerda', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    const splitter = page.getByRole('separator', { name: 'Ancho del código' });
    const start = Number(await splitter.getAttribute('aria-valuenow'));

    await splitter.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(splitter).not.toHaveAttribute('aria-valuenow', String(start));
    expect(Number(await splitter.getAttribute('aria-valuenow'))).toBeLessThan(start);

    const box = await splitter.boundingBox();
    if (!box) throw new Error('Sin separador.');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    const byMouse = Number(await splitter.getAttribute('aria-valuenow'));
    expect(byMouse).toBeGreaterThan(start);

    await page.reload();
    await expect(page.getByRole('separator', { name: 'Ancho del código' })).toHaveAttribute(
      'aria-valuenow',
      String(byMouse),
    );
  });

  // RF-23: the answer is written as it arrives, not all at once when it is complete
  test('la respuesta llega por partes y se ve crecer antes de estar completa', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    // Every length the conversation goes through while the answer arrives
    await conversation(page).evaluate((element) => {
      const lengths: number[] = [];
      (window as unknown as { e2eLengths: number[] }).e2eLengths = lengths;
      new MutationObserver(() => lengths.push(element.textContent?.length ?? 0)).observe(element, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    });
    await askTutor(page, QUESTION);
    const lengths = await page.evaluate(
      () => (window as unknown as { e2eLengths: number[] }).e2eLengths,
    );
    // The question and the indicator are two changes; the chunks of the answer, several more
    expect(new Set(lengths).size).toBeGreaterThan(4);
  });
});
