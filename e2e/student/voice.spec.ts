import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { startAs, USERS } from '../support/session';
import { endListening, fakeSpeech, type FakeRecognition, hear, speechLog } from '../support/speech';
import {
  askForHint,
  askTutor,
  conversation,
  questionField,
  tutorToggle,
  withSettings,
} from '../support/tutor';
import { ASSIGNMENTS, hideTab, openExercise } from '../support/workspace';

const TABLET = { width: 900, height: 800 } as const;
const QUESTION = '¿Qué tiene que devolver la función?';

/** «Dictar», a toggle button: `aria-pressed` says whether it listens. */
function dictateButton(page: Page) {
  return page.getByRole('button', { name: 'Dictar' });
}

/** «El tutor está hablando. Parar», in the header of the tutor while it speaks. */
function speakingButton(page: Page) {
  return page.getByRole('button', { name: 'El tutor está hablando. Parar' });
}

/** The voice on, with the given settings, and the exercise open. */
async function openWithVoice(
  page: Page,
  {
    readAloud = false,
    audioNoticeSeen = true,
    recognition = 'unavailable',
  }: { readAloud?: boolean; audioNoticeSeen?: boolean; recognition?: FakeRecognition } = {},
): Promise<void> {
  await fakeSpeech(page, { recognition });
  await startAs(page, USERS.student);
  await withSettings(page, USERS.student, { voice: true, readAloud, audioNoticeSeen });
  await openExercise(page, ASSIGNMENTS.notStarted);
}

// The voice of the tutor (ficha 03, step 6.1a) with fake speech synthesis: no sound
test.describe('voz del tutor', () => {
  test(
    'accesibilidad: pasa axe con «Escuchar», «Parar» y «Hablando» en la cabecera',
    A11Y,
    async ({ page }) => {
      await openWithVoice(page);
      await askForHint(page);
      await expect(conversation(page).getByRole('button', { name: 'Escuchar' })).toBeVisible();
      await expectNoAxeViolations(page, 'con «Escuchar»');
      await conversation(page).getByRole('button', { name: 'Escuchar' }).click();
      await expect(speakingButton(page)).toBeVisible();
      await expect(conversation(page).getByRole('button', { name: 'Parar' })).toBeVisible();
      await expectNoAxeViolations(page, 'hablando');
    },
  );

  test('con «Leer en voz alta», una respuesta suena sola', async ({ page }) => {
    await openWithVoice(page, { readAloud: true });
    await askTutor(page, QUESTION);
    await expect(speakingButton(page)).toBeVisible();
    await expect.poll(async () => (await speechLog(page)).spoken.length).toBeGreaterThan(0);
  });

  test('«Parar» la calla y el botón no cambia de ancho', async ({ page }) => {
    await openWithVoice(page);
    await askForHint(page);
    const listen = conversation(page).getByRole('button', { name: 'Escuchar' });
    const width = (await listen.boundingBox())?.width;
    await listen.click();
    const stop = conversation(page).getByRole('button', { name: 'Parar' });
    await expect(stop).toBeVisible();
    expect((await stop.boundingBox())?.width).toBe(width);
    await stop.click();
    await expect(speakingButton(page)).toHaveCount(0);
    expect((await speechLog(page)).speaking).toBe(false);
  });

  test('ocultar la pestaña calla al tutor', async ({ page }) => {
    await openWithVoice(page, { readAloud: true });
    await askForHint(page);
    await expect(speakingButton(page)).toBeVisible();
    await hideTab(page);
    await expect(speakingButton(page)).toHaveCount(0);
    expect((await speechLog(page)).speaking).toBe(false);
  });
});

// Dictating a question (ficha 03, step 6.1b) with fake speech recognition: no microphone
test.describe('dictado', () => {
  test(
    'accesibilidad: pasa axe con el aviso del audio, dictando y con un error',
    A11Y,
    async ({ page }) => {
      await openWithVoice(page, { audioNoticeSeen: false });
      await dictateButton(page).click();
      const notice = page.getByRole('status').filter({ hasText: 'Tu navegador envía el audio' });
      await expect(notice).toBeVisible();
      await expectNoAxeViolations(page, 'aviso del audio');
      await notice.getByRole('button', { name: 'Entendido' }).click();
      await expect(page.getByText('Te escucho…')).toBeVisible();
      await expect(dictateButton(page)).toHaveAttribute('aria-pressed', 'true');
      await expectNoAxeViolations(page, 'dictando');
      await endListening(page, 'not-allowed');
      await expect(page.getByRole('alert')).toContainText(
        'No tengo permiso para usar el micrófono',
      );
      await expectNoAxeViolations(page, 'error del dictado');
    },
  );

  test('lo dictado va tras lo escrito, no se envía solo y se envía con Intro', async ({ page }) => {
    await openWithVoice(page);
    await questionField(page).fill('Una duda:');
    await dictateButton(page).click();
    await hear(page, 'qué devuelve', { final: false });
    await expect(questionField(page)).toHaveValue('Una duda: qué devuelve');
    await hear(page, 'qué devuelve la función');
    await expect(questionField(page)).toHaveValue('Una duda: qué devuelve la función');
    await expect(conversation(page).locator('time')).toHaveCount(0);

    await questionField(page).press('Enter');
    await expect(conversation(page).getByText('Una duda: qué devuelve la función')).toBeVisible();
    await expect(dictateButton(page)).toHaveAttribute('aria-pressed', 'false');
  });

  test('Esc para el dictado sin plegar el tutor flotante', async ({ page }) => {
    await page.setViewportSize(TABLET);
    await openWithVoice(page);
    await tutorToggle(page).click();
    await dictateButton(page).click();
    await expect(dictateButton(page)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(dictateButton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(questionField(page)).toBeVisible();
    await expect(tutorToggle(page)).toHaveAttribute('aria-expanded', 'true');
    expect((await speechLog(page)).listens).toHaveLength(1);
  });

  test('un dictado que acaba en silencio sin texto dice «No he entendido nada…»', async ({
    page,
  }) => {
    await openWithVoice(page);
    await dictateButton(page).click();
    await endListening(page);
    await expect(
      page.getByRole('status').filter({ hasText: 'No he entendido nada' }),
    ).toBeVisible();
    await expect(dictateButton(page)).toHaveAttribute('aria-pressed', 'false');
  });

  // What the browser cannot do is in sight, disabled and struck through, with the reason (D-163)
  test('sin reconocimiento de voz en el navegador, «Dictar» y «Llamar al tutor» dicen por qué no', async ({
    page,
  }) => {
    await openWithVoice(page, { recognition: 'none' });
    await expect(questionField(page)).toBeVisible();
    for (const button of [
      dictateButton(page),
      page.getByRole('button', { name: 'Llamar al tutor' }),
    ]) {
      await expect(button).toHaveAttribute('aria-disabled', 'true');
      await expect(button).toHaveAccessibleDescription(/Tu navegador no reconoce la voz/);
    }
  });
});
