import { expect, test } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { startAs, USERS } from '../support/session';
import {
  askForHint,
  askTutor,
  conversation,
  hintButton,
  hintLevel,
  questionField,
  waitOutHint,
} from '../support/tutor';
import { ASSIGNMENTS, openExercise } from '../support/workspace';

const WAIT_NOTE = 'Espera un momento para probar la pista anterior antes de pedir otra.';

// The wait between hints (step 7.4n1, D-157), on the clock of the page: nothing waits 20 s for real
test.describe('espera entre pistas', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install();
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
  });

  test('«Pedir pista» queda con sus segundos, deshabilitado pero enfocable y con su descripción, y se habilita al acabar', async ({
    page,
  }) => {
    await expect(hintButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await askForHint(page);

    await expect(hintButton(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(hintButton(page)).toContainText(/· (19|20) s/);
    // The tooltip, which also describes it, says why after the note
    await expect(hintButton(page)).toHaveAccessibleDescription(new RegExp(`^${WAIT_NOTE}`));
    await hintButton(page).focus();
    await expect(hintButton(page)).toBeFocused();
    // The name does not carry the seconds: it would change every second for a screen reader
    await expect(hintButton(page)).toHaveAccessibleName('Pedir pista');
    // A click while it waits asks nothing (forced: Playwright would wait the 20 s for it to enable)
    await hintButton(page).click({ force: true });
    await expect(conversation(page).locator('time')).toHaveCount(1);
    await expect(hintLevel(page, 1)).toBeVisible();

    await waitOutHint(page);
    await expect(hintButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await expect(hintButton(page)).not.toContainText('· ');
    await expect(hintButton(page)).toBeFocused();
    await askForHint(page);
    await expect(hintLevel(page, 2)).toBeVisible();
  });

  test('recargar durante la espera la sigue contando', async ({ page }) => {
    await askForHint(page);
    await expect(hintButton(page)).toHaveAttribute('aria-disabled', 'true');

    await page.reload();
    await expect(conversation(page).locator('time')).toHaveCount(1);
    await expect(hintButton(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(hintButton(page)).toContainText(/· \d+ s/);

    await waitOutHint(page);
    await expect(hintButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('una pregunta escrita no espera', async ({ page }) => {
    await askForHint(page);
    await expect(hintButton(page)).toHaveAttribute('aria-disabled', 'true');

    await expect(questionField(page)).toBeEnabled();
    await askTutor(page, '¿Qué tiene que devolver la función?');
    await expect(conversation(page).locator('time')).toHaveCount(3);
  });

  test('accesibilidad: pasa axe con la pista esperando', A11Y, async ({ page }) => {
    await askForHint(page);
    await expect(hintButton(page)).toContainText(/· \d+ s/);
    await expectNoAxeViolations(page, 'esperando la pista');
  });
});
