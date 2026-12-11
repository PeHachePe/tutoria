import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { startAs, USERS } from '../support/session';
import { endListening, fakeSpeech, type FakeRecognition, hear, speechLog } from '../support/speech';
import { questionField, withSettings } from '../support/tutor';
import { ASSIGNMENTS, openExercise } from '../support/workspace';

/** «Dictar», a toggle button: `aria-pressed` says whether it listens. */
function dictateButton(page: Page) {
  return page.getByRole('button', { name: 'Dictar' });
}

function callButton(page: Page) {
  return page.getByRole('button', { name: 'Llamar al tutor' });
}

const VOICE_ON_NOTE = 'He activado la voz del tutor. Puedes desactivarla en Ajustes';

/** The exercise open with the voice still off and the notice of the audio seen. */
async function openWithVoiceOff(
  page: Page,
  recognition: FakeRecognition = 'available',
): Promise<void> {
  await fakeSpeech(page, { recognition });
  await startAs(page, USERS.student);
  await withSettings(page, USERS.student, { audioNoticeSeen: true });
  await openExercise(page, ASSIGNMENTS.notStarted);
}

/** The tutor of the mascot, open in the catalog (the general conversation). */
async function openMascotTutor(page: Page): Promise<void> {
  await page.goto('/alumno');
  await page.getByRole('button', { name: 'Abrir el tutor', exact: true }).click();
  await expect(questionField(page)).toBeFocused();
}

// «Dictar» always in sight (ficha 04, step 7.4i6, D-154), with a fake recognition
test.describe('«Dictar» y «Llamar al tutor» con la voz apagada', () => {
  test('salen en el tutor del ejercicio y «Dictar» también en el de la mascota', async ({
    page,
  }) => {
    await openWithVoiceOff(page);
    await expect(dictateButton(page)).toBeVisible();
    await expect(callButton(page)).toBeVisible();

    await openMascotTutor(page);
    await expect(dictateButton(page)).toBeVisible();
  });

  test('pulsar «Dictar» enciende la voz, dice dónde apagarla y empieza a dictar; Ajustes la muestra encendida', async ({
    page,
  }) => {
    await openWithVoiceOff(page);
    await dictateButton(page).click();

    await expect(page.getByText(VOICE_ON_NOTE)).toBeVisible();
    await expect(dictateButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await speechLog(page)).listens).toHaveLength(1);
    // The recognition gives each sentence with its capital letter, as Chrome does
    await hear(page, 'Qué devuelve la función');
    await expect(questionField(page)).toHaveValue('Qué devuelve la función');

    await page.goto('/alumno/ajustes');
    await expect(page.getByRole('switch', { name: /^Hablar con el tutor por voz/ })).toBeChecked();
  });

  test('en el tutor de la mascota, «Dictar» también enciende la voz y dicta', async ({ page }) => {
    await openWithVoiceOff(page);
    await openMascotTutor(page);
    await dictateButton(page).click();

    await expect(page.getByText(VOICE_ON_NOTE)).toBeVisible();
    await expect.poll(async () => (await speechLog(page)).listens).toHaveLength(1);
    await hear(page, 'Qué me queda por hacer');
    await expect(questionField(page)).toHaveValue('Qué me queda por hacer');
  });

  // Where the browser cannot recognise speech, the buttons are in sight, disabled and struck through
  // with the reason (D-163), with the voice off as with it on
  test('sin `SpeechRecognition` en la página, los dos botones dicen por qué no', async ({
    page,
  }) => {
    await openWithVoiceOff(page, 'none');
    await expect(questionField(page)).toBeVisible();
    for (const button of [dictateButton(page), callButton(page)]) {
      await expect(button).toHaveAttribute('aria-disabled', 'true');
      // Disabled but reachable: a keyboard or a screen reader finds it and its reason
      await button.focus();
      await expect(button).toBeFocused();
      await expect(button).toHaveAccessibleDescription(/Tu navegador no reconoce la voz/);
    }
    // A click on it (forced: it is disabled, but reachable) turns on nothing and opens no microphone
    await dictateButton(page).click({ force: true });
    expect((await speechLog(page)).listens).toHaveLength(0);
    await expect(page.getByText(VOICE_ON_NOTE)).toHaveCount(0);
  });

  test(
    'accesibilidad: pasa axe con la nota y el botón ocupado, en el ejercicio y en la mascota',
    A11Y,
    async ({ page }) => {
      await openWithVoiceOff(page);
      await expectNoAxeViolations(page, 'con «Dictar» y la voz apagada');
      await dictateButton(page).click();
      await expect(page.getByText(VOICE_ON_NOTE)).toBeVisible();
      await expect(dictateButton(page)).toHaveAttribute('aria-pressed', 'true');
      await expectNoAxeViolations(page, 'con la nota y dictando');
    },
  );
});

// The voice of the tutor and the download of the recognition (step 7.4m, D-155)
test.describe('voz y tutor', () => {
  /** The voice on, with the quick menu: its notice seen, as the student who chose it. */
  async function openWithVoice(page: Page, recognition: FakeRecognition = 'unavailable') {
    await fakeSpeech(page, { recognition });
    await startAs(page, USERS.student);
    await withSettings(page, USERS.student, { voice: true, audioNoticeSeen: true });
  }

  /** «Más opciones› «Voz del tutor» and one voice of its list. */
  async function chooseVoice(page: Page, voice: RegExp) {
    await page.getByRole('button', { name: 'Más opciones' }).click();
    await page.getByRole('menuitem', { name: 'Voz del tutor' }).click();
    await page.getByRole('menuitemradio', { name: voice }).click();
  }

  test('«Más opciones» › «Voz del tutor» cambia la voz en el tutor del ejercicio, la dice y Ajustes la marca', async ({
    page,
  }) => {
    await openWithVoice(page);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await page.getByRole('button', { name: 'Más opciones' }).click();
    await page.getByRole('menuitem', { name: 'Voz del tutor' }).click();
    // The tutor speaks with the most natural by default: it is the one checked
    await expect(page.getByRole('menuitemradio', { name: /^Google español/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.getByRole('menuitemradio', { name: /^Mónica/ }).click();
    await expect.poll(async () => (await speechLog(page)).spoken).toHaveLength(1);

    await page.goto('/alumno/ajustes');
    await expect(
      page
        .getByRole('radiogroup', { name: 'Voz del tutor' })
        .getByRole('radio', { name: /^Mónica/ }),
    ).toBeChecked();
  });

  test('en el tutor de la mascota, la misma elección', async ({ page }) => {
    await openWithVoice(page);
    await openMascotTutor(page);
    await chooseVoice(page, /^Mónica/);
    await expect.poll(async () => (await speechLog(page)).spoken).toHaveLength(1);

    await page.getByRole('button', { name: 'Más opciones' }).click();
    await page.getByRole('menuitem', { name: 'Voz del tutor' }).click();
    await expect(page.getByRole('menuitemradio', { name: /^Mónica/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('con un reconocimiento que se puede descargar, el primer «Dictar» enseña el aviso con «Reconocer en este equipo» y, al acabar, dicta sin aviso', async ({
    page,
  }) => {
    await fakeSpeech(page, { recognition: 'downloadable' });
    await startAs(page, USERS.student);
    await withSettings(page, USERS.student, { voice: true, audioNoticeSeen: false });
    await openExercise(page, ASSIGNMENTS.notStarted);

    await dictateButton(page).click();
    const notice = page.getByRole('status').filter({ hasText: 'Tu navegador envía el audio' });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('varios MB');
    await notice.getByRole('button', { name: 'Reconocer en este equipo' }).click();

    await expect(notice).toHaveCount(0);
    expect((await speechLog(page)).installs).toEqual(['es-ES']);
    await expect.poll(async () => (await speechLog(page)).listens).toHaveLength(1);
    await hear(page, 'Una duda');
    await expect(questionField(page)).toHaveValue('Una duda');
    await endListening(page);

    await dictateButton(page).click();
    await expect.poll(async () => (await speechLog(page)).listens).toHaveLength(2);
    await expect(notice).toHaveCount(0);
  });

  test(
    'accesibilidad: pasa axe con el menú de voces y con el aviso con la descarga',
    A11Y,
    async ({ page }) => {
      await fakeSpeech(page, { recognition: 'downloadable' });
      await startAs(page, USERS.student);
      await withSettings(page, USERS.student, { voice: true, audioNoticeSeen: false });
      await openExercise(page, ASSIGNMENTS.notStarted);
      await page.getByRole('button', { name: 'Más opciones' }).click();
      await page.getByRole('menuitem', { name: 'Voz del tutor' }).click();
      await expect(page.getByRole('menuitemradio', { name: /^Mónica/ })).toBeVisible();
      await expectNoAxeViolations(page, 'menú de voces');
      // Choosing the voice it already has closes both menus
      await page.getByRole('menuitemradio', { name: /^Google español/ }).click();
      await expect(page.getByRole('menu')).toHaveCount(0);

      await dictateButton(page).click();
      await expect(page.getByRole('button', { name: 'Reconocer en este equipo' })).toBeVisible();
      await expectNoAxeViolations(page, 'aviso con la descarga');
    },
  );
});
