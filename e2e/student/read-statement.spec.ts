import { expect, test, type Page } from '@playwright/test';

import { DAW_GROUP_ID } from '../../src/app/data/mock/fixtures/users';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';
import { fakeSpeech, speechLog } from '../support/speech';
import { conversation, withSettings } from '../support/tutor';
import { ASSIGNMENTS, openExercise } from '../support/workspace';

const PHONE = VIEWPORTS[0];
const QUESTION = 'Léeme el enunciado y explícamelo';

/** «Léeme el enunciado», beside the title of the statement. */
function readButton(page: Page) {
  return page.getByRole('button', { name: /^(Léeme el enunciado|Preparando la voz…)$/ });
}

/** The question is in the conversation and the tutor has answered it. */
async function expectAnswered(page: Page): Promise<void> {
  await expect(conversation(page).getByText(QUESTION)).toBeVisible();
  await expect(conversation(page).locator('time')).toHaveCount(2);
  await expect(conversation(page).getByText('El tutor está escribiendo…')).toHaveCount(0);
}

// «Léeme el enunciado» (ficha 03, step 7.4n1, D-157) with the simulated data and a fake voice
test.describe('«Léeme el enunciado»', () => {
  test('lleva la pregunta a la conversación, el tutor la explica sin código y suena aunque «Leer las respuestas» esté apagado', async ({
    page,
  }) => {
    await fakeSpeech(page);
    await startAs(page, USERS.student);
    await withSettings(page, USERS.student, {
      voice: true,
      readAloud: false,
      audioNoticeSeen: true,
    });
    await openExercise(page, ASSIGNMENTS.notStarted);

    await readButton(page).click();
    await expectAnswered(page);
    // An explanation in words: no block of code to copy
    await expect(
      conversation(page).getByRole('button', { name: 'Copiar', exact: true }),
    ).toHaveCount(0);
    await expect.poll(async () => (await speechLog(page)).spoken.length).toBeGreaterThan(0);
  });

  test('con la voz apagada la enciende, lo dice y lee', async ({ page }) => {
    await fakeSpeech(page);
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await expect(readButton(page)).toBeVisible();

    await readButton(page).click();
    await expect(
      page.getByText('He activado la voz del tutor. Puedes desactivarla en Ajustes'),
    ).toBeVisible();
    await expectAnswered(page);
    await expect.poll(async () => (await speechLog(page)).spoken.length).toBeGreaterThan(0);
  });

  test('en el móvil, abre la pestaña «Tutor»', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await fakeSpeech(page);
    await startAs(page, USERS.student);
    await withSettings(page, USERS.student, { voice: true, audioNoticeSeen: true });
    await openExercise(page, ASSIGNMENTS.notStarted);
    await expect(page.getByRole('tab', { name: 'Ejercicio' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await readButton(page).click();
    await expect(page.getByRole('tab', { name: /^Tutor/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expectAnswered(page);
  });

  test('no sale con el ejercicio entregado', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.submitted);
    await expect(page.getByRole('heading', { level: 2, name: 'Enunciado' })).toBeVisible();
    await expect(readButton(page)).toHaveCount(0);
  });

  test('no sale con el modo examen de su clase', async ({ page }) => {
    await startAs(page, USERS.student, {
      seed: (tables) => ({
        ...tables,
        groups: tables.groups.map((group) =>
          group.id === DAW_GROUP_ID ? { ...group, examMode: true } : group,
        ),
      }),
    });
    await openExercise(page, ASSIGNMENTS.notStarted);
    await expect(page.getByRole('heading', { level: 2, name: 'Enunciado' })).toBeVisible();
    await expect(readButton(page)).toHaveCount(0);
  });

  test(
    'accesibilidad: pasa axe con el botón y con el aviso de la voz encendida',
    A11Y,
    async ({ page }) => {
      await fakeSpeech(page);
      await startAs(page, USERS.student);
      await openExercise(page, ASSIGNMENTS.notStarted);
      await expectNoAxeViolations(page, 'con «Léeme el enunciado»');
      await readButton(page).click();
      await expect(page.getByText('He activado la voz del tutor.')).toBeVisible();
      await expectNoAxeViolations(page, 'con el aviso de la voz');
    },
  );
});
