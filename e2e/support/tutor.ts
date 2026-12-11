import { expect, type Locator, type Page } from '@playwright/test';

import { HINT_WAIT_MS } from '../../src/app/student/workspace/tutor/hint-wait';

/** «Pedir pista», or «Otra pista» at the last level. */
export function hintButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Pedir pista|Otra pista)$/ });
}

/** The field of the question. */
export function questionField(page: Page): Locator {
  return page.getByRole('textbox', { name: 'Pregunta al tutor' });
}

/** The conversation, which scrolls on its own. */
export function conversation(page: Page): Locator {
  return page.getByRole('group', { name: 'Conversación con el tutor' });
}

/** The floating mascot that opens and folds the tutor. */
export function tutorToggle(page: Page): Locator {
  return page.getByRole('button', {
    name: /^(Abrir el tutor(, respuesta nueva)?|Cerrar el tutor)$/,
  });
}

/**
 * The times under the messages: each question has one, and each answer once it is complete, so
 * their count says when an answer has arrived.
 */
function times(page: Page): Locator {
  return conversation(page).locator('time');
}

/** Waits until `added` more messages are complete and nothing is being written. */
async function waitForMessages(page: Page, before: number, added: number): Promise<void> {
  await expect(times(page)).toHaveCount(before + added);
  await expect(conversation(page).getByText('El tutor está escribiendo…')).toHaveCount(0);
}

/** Writes a question and sends it with Intro, and waits for the answer. */
export async function askTutor(page: Page, question: string): Promise<void> {
  await questionField(page).fill(question);
  await sendQuestion(page);
}

/** Sends with Intro the question already in the field (written or dictated), and waits. */
export async function sendQuestion(page: Page): Promise<void> {
  const before = await times(page).count();
  await questionField(page).press('Enter');
  await waitForMessages(page, before, 2);
}

/** Asks for a hint and waits for the answer. */
export async function askForHint(page: Page): Promise<void> {
  const before = await times(page).count();
  await hintButton(page).click();
  await waitForMessages(page, before, 1);
}

/**
 * Lets the wait between hints go by (D-157: «Pedir pista» waits 20 s after a hint), on the clock of
 * the page, which the test installs before the first page (`page.clock.install()`).
 */
export async function waitOutHint(page: Page): Promise<void> {
  await page.clock.fastForward(HINT_WAIT_MS);
}

/** The meter of the hint level, by its words («Pista nivel 2 de 3 · Concepto»). */
export function hintLevel(page: Page, level: 0 | 1 | 2 | 3): Locator {
  return page.getByText(
    level === 0 ? 'Sin pistas pedidas' : new RegExp(`^Pista nivel ${level} de 3`),
  );
}

/**
 * How long the proactive tutor waits after a change of the code (the student is writing) plus one
 * check every 15 s (`DEFAULT_PROACTIVE_TIMING`, 2.7): what to jump with `page.clock` after a run.
 */
export const PROACTIVE_WAIT_MS = 31_000;

/** «Pregúntale al tutor por qué falla el ejemplo N», the shortcut of a failed example (6.2d). */
export function askAboutExample(page: Page, example = 1): Locator {
  return page.getByRole('button', {
    name: `Pregúntale al tutor por qué falla el ejemplo ${example}`,
  });
}

/** The bubble beside the folded mascot with an answer or an error: it opens the tutor. */
export function bubble(page: Page): Locator {
  return page.getByRole('button', { name: /^Abrir el tutor: / });
}

/** Settings of the student (ficha 05) as the settings store keeps them in localStorage. */
const SETTING_KEYS = {
  voice: 'tutoria.voice',
  readAloud: 'tutoria.read-aloud',
  audioNoticeSeen: 'tutoria.audio-notice-seen',
  interruptBySpeaking: 'tutoria.interrupt-by-speaking',
  controlInterrupts: 'tutoria.control-interrupts',
  proactive: 'tutoria.proactive',
} as const;

/**
 * Starts the test with these settings of `userId` already chosen, as the settings screen would
 * leave them, so each test of the workspace does not go through it. It must run after `startAs()`,
 * which empties the storage, and before the first `page.goto()`.
 */
export async function withSettings(
  page: Page,
  userId: string,
  settings: Partial<Record<keyof typeof SETTING_KEYS, boolean>>,
): Promise<void> {
  const entries = Object.entries(settings).map(
    ([name, on]) =>
      [`${SETTING_KEYS[name as keyof typeof SETTING_KEYS]}.${userId}`, String(on)] as const,
  );
  await page.addInitScript((entries) => {
    // Only on the first load, as `startAs()`: later reloads keep what the student changed
    if (sessionStorage.getItem('e2e-settings')) return;
    sessionStorage.setItem('e2e-settings', 'yes');
    for (const [key, value] of entries) localStorage.setItem(key, value);
  }, entries);
}
