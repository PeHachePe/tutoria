import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { startAs, USERS } from '../support/session';
import {
  bubble,
  conversation,
  PROACTIVE_WAIT_MS,
  questionField,
  withSettings,
} from '../support/tutor';
import {
  ASSIGNMENTS,
  openExercise,
  runButton,
  runCode,
  results,
  SUM_CODE,
} from '../support/workspace';

/** The label over each intervention of the tutor in the conversation. */
function interventions(page: Page) {
  return conversation(page).getByText('El tutor te escribe', { exact: true });
}

/**
 * Waits until `count` interventions are complete: the label comes with the first words, and the
 * time under the answer only when it is whole. Until then the tutor is answering, and a run then
 * gets no congratulations, which never wait (2.7).
 */
async function expectInterventions(page: Page, count: number): Promise<void> {
  await expect(interventions(page)).toHaveCount(count);
  await expect(conversation(page).locator('time')).toHaveCount(count);
}

/** Runs the tests again with the same code, and waits for the results. */
async function runAgain(page: Page): Promise<void> {
  await runButton(page).click();
  await expect(page.getByRole('button', { name: 'Ejecutar pruebas' })).toBeEnabled();
  await expect(results(page)).toBeVisible();
}

/** The same test failing in three runs in a row: the threshold of the exercise (2.7). */
async function failThreeTimes(page: Page): Promise<void> {
  await runCode(page, SUM_CODE.partial);
  await runAgain(page);
  await runAgain(page);
}

/**
 * The exercise open with the clock of the page, to jump over the 15 s of writing and of each check
 * (and the 3 min between interventions) instead of waiting for them.
 */
async function openWithClock(page: Page, { proactive = true } = {}): Promise<void> {
  await page.clock.install();
  await startAs(page, USERS.student);
  if (!proactive) await withSettings(page, USERS.student, { proactive: false });
  await openExercise(page, ASSIGNMENTS.notStarted);
}

// The proactive tutor (ficha 03, steps 2.7, 6.2a and 6.2b) with the scripted tutor
test.describe('tutor proactivo', () => {
  test(
    'accesibilidad: pasa axe con una intervención en la conversación',
    A11Y,
    async ({ page }) => {
      await openWithClock(page);
      await failThreeTimes(page);
      await page.clock.fastForward(PROACTIVE_WAIT_MS);
      await expectInterventions(page, 1);
      await expectNoAxeViolations(page, 'con una intervención');
    },
  );

  test('tres ejecuciones con la misma prueba fallando traen «El tutor te escribe», que no se repite en la siguiente', async ({
    page,
  }) => {
    await openWithClock(page);
    // Two failures are under the threshold: not even the timer finds a reason
    await runCode(page, SUM_CODE.partial);
    await runAgain(page);
    await page.clock.fastForward(PROACTIVE_WAIT_MS);
    await expect(interventions(page)).toHaveCount(0);

    // The third one reaches it, and the check right after the run steps in
    await runAgain(page);
    await expectInterventions(page, 1);

    await runAgain(page);
    await page.clock.fastForward(PROACTIVE_WAIT_MS);
    await expectInterventions(page, 1);
  });

  test('arreglar el código trae la felicitación al momento', async ({ page }) => {
    await openWithClock(page);
    await failThreeTimes(page);
    await page.clock.fastForward(PROACTIVE_WAIT_MS);
    await expectInterventions(page, 1);

    // Without jumping the clock: an achievement does not wait for the writing nor the cooldown
    await runCode(page, SUM_CODE.solved);
    await expect(results(page)).toContainText('Todas superadas');
    await expectInterventions(page, 2);
  });

  test('con «El tutor puede escribirme por iniciativa propia» desactivado, ninguna', async ({
    page,
  }) => {
    await openWithClock(page, { proactive: false });
    await failThreeTimes(page);
    await page.clock.fastForward(PROACTIVE_WAIT_MS);
    await runCode(page, SUM_CODE.solved);
    await page.clock.fastForward(PROACTIVE_WAIT_MS);
    await expect(results(page)).toContainText('Todas superadas');
    await expect(interventions(page)).toHaveCount(0);
  });

  test('con una pregunta a medio escribir, la intervención espera a que el campo se vacíe', async ({
    page,
  }) => {
    await openWithClock(page);
    await questionField(page).fill('Una duda');
    await failThreeTimes(page);
    await page.clock.fastForward(PROACTIVE_WAIT_MS);
    await expect(interventions(page)).toHaveCount(0);

    await questionField(page).fill('');
    await page.clock.fastForward(PROACTIVE_WAIT_MS);
    await expectInterventions(page, 1);
  });

  test('con el tutor plegado, la intervención asoma en el bocadillo, que abre el tutor', async ({
    page,
  }) => {
    await openWithClock(page);
    await page.getByRole('button', { name: 'Ampliar el código' }).click();
    await failThreeTimes(page);
    await page.clock.fastForward(PROACTIVE_WAIT_MS);
    await expect(bubble(page)).toBeVisible();
    await bubble(page).click();
    await expectInterventions(page, 1);
  });

  test('con la proactividad desactivada, el bocadillo no asoma', async ({ page }) => {
    await openWithClock(page, { proactive: false });
    await page.getByRole('button', { name: 'Ampliar el código' }).click();
    await failThreeTimes(page);
    await page.clock.fastForward(PROACTIVE_WAIT_MS);
    await expect(results(page)).toBeVisible();
    await expect(bubble(page)).toHaveCount(0);
  });
});
