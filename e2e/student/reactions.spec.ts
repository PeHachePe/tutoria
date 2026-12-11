import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { startAs, USERS } from '../support/session';
import { askForHint, askTutor, hintButton, waitOutHint } from '../support/tutor';
import { ASSIGNMENTS, editor, openExercise, writeCode } from '../support/workspace';

/** A question with a reaction in the simulated tutor, as one for a hint. */
const QUESTION = '¿Por dónde empiezo?';

/** The pieces of the reactions on screen: decorative, so only a data-testid finds the layer (4.8). */
function reactionPieces(page: Page) {
  return page.getByTestId('reaction-overlay').locator('.reaction-piece');
}

/** The reactions on screen, each named by the last of its pieces. */
function reactionsOnScreen(page: Page) {
  return page.getByTestId('reaction-overlay').locator('[data-ends]');
}

// The tutor's reactions in the workspace (1.8): with motion, as the rest of the e2e run without it
test.describe('reacciones del tutor', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('una pista lanza la reacción y mueve la mascota del tutor', async ({ page }) => {
    await page.clock.install();
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await askForHint(page);
    await expect.poll(() => reactionPieces(page).count()).toBeGreaterThan(1);
    // The mascot of the conversation appears with the first answer, and moves with the next ones
    const mascot = page.locator('app-tutor-panel app-mascot').first();
    await waitOutHint(page);
    await askForHint(page);
    await expect(mascot).toHaveClass(/mascot-move-/);
  });

  // A hint and a question at once: a second hint waits 20 s (D-157), a question never does
  test('una pista y una pregunta seguidas se suman sin cortar la primera reacción', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await hintButton(page).click();
    await expect.poll(() => reactionsOnScreen(page).count()).toBeGreaterThan(0);
    await askTutor(page, QUESTION);
    await expect.poll(() => reactionsOnScreen(page).count()).toBe(2);
    await expect(reactionPieces(page)).toHaveCount(0, { timeout: 15_000 });
  });

  test('se puede escribir en el editor mientras dura una reacción', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await askForHint(page);
    await expect.poll(() => reactionPieces(page).count()).toBeGreaterThan(1);
    await writeCode(page, 'function sum(numbers) {}');
    expect(await reactionPieces(page).count()).toBeGreaterThan(0);
    await expect(editor(page)).toHaveText('function sum(numbers) {}');
  });

  // RF-10 and CU-03, 4a: with the reactions reduced in the settings, a single icon in the exercise
  test('con «Reducidas» en los ajustes, una pista lanza un solo icono', async ({ page }) => {
    await startAs(page, USERS.student);
    await page.goto(APP_PATHS.student.settings);
    await page.getByRole('radio', { name: 'Reducidas' }).click();
    await expect(page.getByRole('radio', { name: 'Reducidas' })).toBeChecked();
    await openExercise(page, ASSIGNMENTS.notStarted);
    await askForHint(page);
    await expect(reactionPieces(page)).toHaveCount(1);
  });
});
