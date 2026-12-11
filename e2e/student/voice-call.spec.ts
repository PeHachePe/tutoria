import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';
import { fakeSpeech, finishSpeaking, hear, speechLog } from '../support/speech';
import { conversation, questionField, tutorToggle, withSettings } from '../support/tutor';
import { ASSIGNMENTS, openExercise } from '../support/workspace';

const PHONE = VIEWPORTS[0];
const TABLET = { width: 900, height: 800 } as const;
// The recognition of the browser gives each sentence with its capital letter, as Chrome does
const QUESTION = 'Qué tiene que devolver la función';

/** The card of the call, with its state, what it understands or says, and its buttons. */
function callCard(page: Page) {
  return page.getByRole('group', { name: 'Llamada con el tutor' });
}

/** The state the card names, in the line by its icon. */
function callState(page: Page, state: string) {
  return callCard(page).getByText(state, { exact: true });
}

/**
 * Ends every sentence the tutor is saying, until the call listens again: «Te escucho» and the
 * microphone open. The card already says «Te escucho» while the call rings and greets, with the
 * microphone still closed (7.4n7a): what is said then is not heard (7.4g1).
 */
async function finishTalking(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      const { speaking, listening } = await speechLog(page);
      if (speaking) await finishSpeaking(page);
      return listening && (await callState(page, 'Te escucho').isVisible());
    })
    .toBe(true);
}

/** The voice on and the notice seen, the exercise open and the call started, listening. */
async function startCall(
  page: Page,
  { interruptBySpeaking = false }: { interruptBySpeaking?: boolean } = {},
): Promise<void> {
  await fakeSpeech(page);
  await startAs(page, USERS.student);
  await withSettings(page, USERS.student, {
    voice: true,
    audioNoticeSeen: true,
    interruptBySpeaking,
  });
  await openExercise(page, ASSIGNMENTS.notStarted);
  const call = page.getByRole('button', { name: 'Llamar al tutor' });
  // Docked, the tutor has its call button and no toggle; folded, only the toggle: wait for either,
  // as isVisible() does not wait and the tutor may not have rendered yet
  await expect(call.or(tutorToggle(page)).first()).toBeVisible();
  if (!(await call.isVisible())) await tutorToggle(page).click();
  await call.click();
  // It greets first («Te escucho.»), and then listens
  await expect(callCard(page)).toBeVisible();
  await finishTalking(page);
}

/** Says a question in the call: it shows what it understands, and the silence sends it. */
async function sayQuestion(page: Page, text = QUESTION): Promise<void> {
  await hear(page, text, { final: false });
  await expect(callCard(page)).toContainText(text);
  await hear(page, text);
}

// The call with the tutor (ficha 03, step 6.1c), with fake speech synthesis and recognition
test.describe('llamada con el tutor', () => {
  test('accesibilidad: pasa axe con la tarjeta en sus cinco estados', A11Y, async ({ page }) => {
    test.slow();
    await startCall(page);
    await expectNoAxeViolations(page, 'te escucho');
    await hear(page, QUESTION, { final: false });
    await expect(callCard(page).getByRole('button', { name: 'Corregir' })).toBeVisible();
    await expectNoAxeViolations(page, 'entendiendo');
    await hear(page, QUESTION);
    await expect(callState(page, 'Pensando…').or(callState(page, 'Hablando…'))).toBeVisible();
    await expectNoAxeViolations(page, 'pensando');
    await expect(callState(page, 'Hablando…')).toBeVisible();
    await expectNoAxeViolations(page, 'hablando');
    await finishTalking(page);
    await page.keyboard.press('Control+.');
    await expect(callState(page, 'En espera')).toBeVisible();
    await expectNoAxeViolations(page, 'en espera');
  });

  test('una pregunta dicha recibe su respuesta: «Te escucho», lo que entiende, «Pensando…», «Hablando…» con el subtítulo y otra vez «Te escucho»', async ({
    page,
  }) => {
    await startCall(page);
    await expect(callState(page, 'Te escucho')).toBeVisible();
    await sayQuestion(page);
    await expect(callState(page, 'Hablando…')).toBeVisible({ timeout: 10_000 });
    const saying = (await speechLog(page)).spoken.at(-1) ?? '';
    await expect(callCard(page)).toContainText(saying.slice(0, 20));
    await finishTalking(page);
    await expect(conversation(page).getByText(QUESTION)).toBeVisible();
    await expect(conversation(page).locator('time')).toHaveCount(2);
  });

  test('Control solo interrumpe, Ctrl + . pausa y retoma, y Esc descarta lo que entiende', async ({
    page,
  }) => {
    await startCall(page);
    // Away from «En llamada»: with its tooltip open, Esc closes the tooltip first (WCAG 1.4.13)
    await page.mouse.move(0, 0);
    await page.keyboard.press('Control+.');
    await expect(callState(page, 'En espera')).toBeVisible();
    await page.keyboard.press('Control+.');
    await expect(callState(page, 'Te escucho')).toBeVisible();

    await hear(page, 'Esto no', { final: false });
    await expect(callCard(page)).toContainText('Esto no');
    await page.keyboard.press('Escape');
    await expect(callCard(page)).not.toContainText('Esto no');
    await expect(callState(page, 'Te escucho')).toBeVisible();

    await sayQuestion(page);
    await expect(callState(page, 'Hablando…')).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Control');
    await expect(callState(page, 'Te escucho')).toBeVisible();
    expect((await speechLog(page)).speaking).toBe(false);
  });

  test('«Corregir» deja lo que entiende en el campo para escribirlo', async ({ page }) => {
    await startCall(page);
    await hear(page, 'Qué devuelve', { final: false });
    await callCard(page).getByRole('button', { name: 'Corregir' }).click();
    await expect(questionField(page)).toHaveValue('Qué devuelve');
    await expect(questionField(page)).toBeFocused();
    await expect(conversation(page).locator('time')).toHaveCount(0);
  });

  test('«Colgar» acaba la llamada y devuelve el foco a «Llamar al tutor»', async ({ page }) => {
    await startCall(page);
    await callCard(page).getByRole('button', { name: 'Colgar' }).click();
    await expect(callCard(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Llamar al tutor' })).toBeFocused();
  });

  test('plegado, la línea sobre la mascota dice dónde está, y «Colgar» da el foco a la mascota', async ({
    page,
  }) => {
    await page.setViewportSize(TABLET);
    await startCall(page);
    await page.getByRole('button', { name: 'Minimizar el tutor' }).click();
    await expect(callCard(page)).toHaveCount(0);
    // The line says the state, and what it understands while the student speaks
    // The innermost box with «Colgar»: beside it, a live region says the same to screen readers
    const line = page
      .locator('div')
      .filter({ has: page.getByRole('button', { name: 'Colgar' }) })
      .last();
    await expect(line).toContainText('Te escucho');
    await hear(page, 'Una pregunta', { final: false });
    await expect(line).toContainText('Una pregunta');
    await expectNoAxeViolations(page, 'plegado en una llamada');
    await page.getByRole('button', { name: 'Colgar' }).click();
    await expect(page.getByRole('button', { name: 'Colgar' })).toHaveCount(0);
    await expect(tutorToggle(page)).toBeFocused();
  });

  test('en el móvil, la pestaña dice «Tutor, en llamada»', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await fakeSpeech(page);
    await startAs(page, USERS.student);
    await withSettings(page, USERS.student, { voice: true, audioNoticeSeen: true });
    await openExercise(page, ASSIGNMENTS.notStarted);
    await page.getByRole('tab', { name: 'Tutor', exact: true }).click();
    await page.getByRole('button', { name: 'Llamar al tutor' }).click();
    await page.getByRole('tab', { name: 'Código' }).click();
    await expect(page.getByRole('tab', { name: 'Tutor, en llamada', exact: true })).toBeVisible();
  });

  test(
    'accesibilidad: pasa axe en los ajustes con «Interrumpir al tutor hablando»',
    A11Y,
    async ({ page }) => {
      await fakeSpeech(page);
      await startAs(page, USERS.student);
      await withSettings(page, USERS.student, { voice: true });
      await page.goto('/alumno/ajustes');
      await expect(
        page.getByRole('switch', { name: 'Interrumpir al tutor hablando' }),
      ).toBeVisible();
      await expectNoAxeViolations(page, 'ajustes de la llamada');
    },
  );
});
