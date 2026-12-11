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

/** What a call test sets before: «Interrumpir al tutor hablando» and the key Control. */
interface CallSettings {
  readonly interruptBySpeaking?: boolean;
  readonly controlInterrupts?: boolean;
}

/** The card of the call, with its state, what it understands or says, and its buttons. */
function callCard(page: Page) {
  return page.getByRole('group', { name: 'Llamada con el tutor' });
}

/** The state the card names, in the line by its icon. */
function callState(page: Page, state: string) {
  return callCard(page).getByText(state, { exact: true });
}

/**
 * Ends every sentence the tutor is saying, until the call listens again: «Te escucho», which the
 * card says only with the microphone open (7.4g2). While it rings and greets it says «Llamando…».
 */
async function finishTalking(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      if ((await speechLog(page)).speaking) await finishSpeaking(page);
      return callState(page, 'Te escucho').isVisible();
    })
    .toBe(true);
}

/**
 * The voice on and the notice seen, the exercise open and the call started: it rings and greets,
 * with the microphone still closed.
 */
async function beginCall(
  page: Page,
  { interruptBySpeaking = false, controlInterrupts }: CallSettings = {},
): Promise<void> {
  await fakeSpeech(page);
  await startAs(page, USERS.student);
  await withSettings(page, USERS.student, {
    voice: true,
    audioNoticeSeen: true,
    interruptBySpeaking,
    ...(controlInterrupts === undefined ? {} : { controlInterrupts }),
  });
  await openExercise(page, ASSIGNMENTS.notStarted);
  const call = page.getByRole('button', { name: 'Llamar al tutor' });
  // Docked, the tutor has its call button and no toggle; folded, only the toggle: wait for either,
  // as isVisible() does not wait and the tutor may not have rendered yet
  await expect(call.or(tutorToggle(page)).first()).toBeVisible();
  if (!(await call.isVisible())) await tutorToggle(page).click();
  await call.click();
  await expect(callCard(page)).toBeVisible();
}

/** The call started and listening: its greeting said, the microphone open. */
async function startCall(page: Page, settings: CallSettings = {}): Promise<void> {
  await beginCall(page, settings);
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

/** «Ajustes de la llamada», the button of the menu inside the card. */
function callMenuButton(page: Page) {
  return callCard(page).getByRole('button', { name: 'Ajustes de la llamada' });
}

/** The speed chosen in Ajustes › Voz, as its toggle group says it. */
async function expectSpeedInSettings(page: Page, label: 'Lenta' | 'Normal' | 'Rápida') {
  await page.goto('/alumno/ajustes');
  const group = page.getByRole('radiogroup', { name: 'Velocidad' });
  await expect(group.getByRole('radio', { name: label })).toBeChecked();
}

// What is said and chosen during a call (steps 7.4n7a and 7.4n7b), with fake speech
test.describe('llamada: órdenes, ajustes y frases', () => {
  test('mientras suena y saluda dice «Llamando…», con el micrófono cerrado, y «Te escucho» solo con él abierto (7.4g2)', async ({
    page,
  }) => {
    await beginCall(page);
    await expect(callState(page, 'Llamando…')).toBeVisible();
    await expect(callCard(page)).toContainText('Micrófono cerrado.');
    await expect(callState(page, 'Te escucho')).toHaveCount(0);
    expect((await speechLog(page)).listening).toBe(false);

    await finishTalking(page);
    expect((await speechLog(page)).listening).toBe(true);
    await expect(callState(page, 'Llamando…')).toHaveCount(0);
    await expect(callCard(page)).toContainText('Habla cuando quieras.');
  });

  test('«más despacio» dicho solo cambia la velocidad a «Lenta», lo dice el tutor y sigue en Ajustes', async ({
    page,
  }) => {
    await startCall(page);
    await hear(page, 'Más despacio');
    await expect.poll(async () => (await speechLog(page)).spoken).toContain('Vale, más despacio.');
    // An order is not a question: nothing goes to the conversation
    await expect(conversation(page).locator('time')).toHaveCount(0);

    await finishTalking(page);
    await callCard(page).getByRole('button', { name: 'Colgar' }).click();
    await expectSpeedInSettings(page, 'Lenta');
  });

  test('«repite la última pista» va dentro de una frase, así que se envía como pregunta', async ({
    page,
  }) => {
    await startCall(page);
    await hear(page, 'Repite la última pista');
    await expect(conversation(page).getByText('Repite la última pista')).toBeVisible();
    await expect(conversation(page).locator('time')).toHaveCount(2);
  });

  test('«cuelga» dicho solo cuelga', async ({ page }) => {
    await startCall(page);
    await hear(page, 'Cuelga');
    await expect(callCard(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Llamar al tutor' })).toBeFocused();
    await expect(conversation(page).locator('time')).toHaveCount(0);
  });

  test('mientras el tutor dice una respuesta, su frase está resaltada en la burbuja', async ({
    page,
  }) => {
    await startCall(page);
    await sayQuestion(page);
    await expect(callState(page, 'Hablando…')).toBeVisible({ timeout: 10_000 });
    // Only the eye sees it, by its colours: the sentence that sounds is the one the card shows
    const highlighted = conversation(page).locator('span.bg-tertiary');
    await expect(highlighted.first()).toBeVisible();
    const saying = (await speechLog(page)).spoken.at(-1) ?? '';
    const marked = ((await highlighted.allTextContents()) as string[]).join('').trim();
    expect(marked).not.toBe('');
    expect(saying).toContain(marked.slice(0, 20));
  });

  test('en el menú de la llamada, elegir no lo cierra; Esc lo cierra con el foco en su botón sin descartar lo que se decía, y Ajustes › Voz muestra lo elegido', async ({
    page,
  }) => {
    await startCall(page);
    await hear(page, 'Esto lo estoy diciendo', { final: false });
    await expect(callCard(page)).toContainText('Esto lo estoy diciendo');

    await callMenuButton(page).click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await menu.getByRole('menuitemradio', { name: 'Lenta' }).click();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitemradio', { name: 'Lenta' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await menu.getByRole('menuitemcheckbox', { name: 'Interrumpir al tutor hablando' }).click();
    await expect(menu).toBeVisible();
    await expect(
      menu.getByRole('menuitemcheckbox', { name: 'Interrumpir al tutor hablando' }),
    ).toHaveAttribute('aria-checked', 'true');

    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(callMenuButton(page)).toBeFocused();
    // Esc closed only the menu: the call goes on and what was being said is still there
    await expect(callCard(page)).toContainText('Esto lo estoy diciendo');

    await callCard(page).getByRole('button', { name: 'Colgar' }).click();
    await expectSpeedInSettings(page, 'Lenta');
    await expect(page.getByRole('switch', { name: 'Interrumpir al tutor hablando' })).toBeChecked();
  });

  test('con el tutor hablando, activar «Interrumpir al tutor hablando» abre el micrófono', async ({
    page,
  }) => {
    await startCall(page);
    await sayQuestion(page);
    await expect(callState(page, 'Hablando…')).toBeVisible({ timeout: 10_000 });
    expect((await speechLog(page)).listening).toBe(false);

    await callMenuButton(page).click();
    await page
      .getByRole('menu')
      .getByRole('menuitemcheckbox', { name: 'Interrumpir al tutor hablando' })
      .click();
    await expect.poll(async () => (await speechLog(page)).listening).toBe(true);
  });

  test('con «Interrumpir al tutor con la tecla Control» apagado en Ajustes, Control solo no corta al tutor y «Interrumpir» no nombra la tecla', async ({
    page,
  }) => {
    await fakeSpeech(page);
    await startAs(page, USERS.student);
    await withSettings(page, USERS.student, { voice: true, audioNoticeSeen: true });
    await page.goto('/alumno/ajustes');
    const control = page.getByRole('switch', { name: 'Interrumpir al tutor con la tecla Control' });
    await expect(control).toBeChecked();
    await control.click();
    await expect(control).not.toBeChecked();

    await openExercise(page, ASSIGNMENTS.notStarted);
    await page.getByRole('button', { name: 'Llamar al tutor' }).click();
    await finishTalking(page);
    await sayQuestion(page);
    await expect(callState(page, 'Hablando…')).toBeVisible({ timeout: 10_000 });
    const interrupt = callCard(page).getByRole('button', { name: 'Interrumpir' });
    await expect(interrupt).not.toHaveAttribute('aria-keyshortcuts', /.+/);

    await page.keyboard.press('Control');
    // Two frames, so a change the key made would be on the screen by now
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    await expect(callState(page, 'Hablando…')).toBeVisible();
    expect((await speechLog(page)).speaking).toBe(true);

    // The button still does it
    await interrupt.click();
    await expect(callState(page, 'Te escucho')).toBeVisible();
    expect((await speechLog(page)).speaking).toBe(false);
  });

  test(
    'accesibilidad: pasa axe con el menú de la llamada abierto y «Llamando…»',
    A11Y,
    async ({ page }) => {
      await beginCall(page);
      await expect(callState(page, 'Llamando…')).toBeVisible();
      await expectNoAxeViolations(page, 'llamando');
      await finishTalking(page);
      await callMenuButton(page).click();
      await expect(page.getByRole('menu')).toBeVisible();
      await expectNoAxeViolations(page, 'menú de la llamada');
    },
  );
});
