import { expect, test, type Page } from '@playwright/test';

import { startAs, USERS } from '../support/session';
import { askForHint, askTutor, conversation, hintButton, tutorToggle } from '../support/tutor';
import {
  ASSIGNMENTS,
  editor,
  openExercise,
  runCode,
  SUM_CODE,
  SUM_TITLE,
} from '../support/workspace';

const TABLET = { width: 900, height: 800 } as const;
const QUESTION = '¿Qué tiene que devolver la función?';
/** The tutor takes code up to this long (MAX_CODE_LENGTH): one character more is too long. */
const TOO_LONG = 50_001;

/** «Más opciones» of the tutor, and one of its items. */
async function chooseFromMenu(page: Page, item: string): Promise<void> {
  await page.getByRole('button', { name: 'Más opciones' }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

/** What the clipboard of the page holds: copying wrote to the real one, which the test may read. */
function clipboardText(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}

// What the student does with the conversation (ficha 04, steps 6.1c, 7.4b and 7.4k5), with the
// simulated data
test.describe('conversación con el tutor', () => {
  test.beforeEach(async ({ context, page }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
  });

  test('«Más opciones» › «Copiar la conversación» copia lo que se ve y lo dice', async ({
    page,
  }) => {
    await expect(page.getByRole('button', { name: 'Más opciones' })).toHaveCount(0);
    await askTutor(page, QUESTION);

    await chooseFromMenu(page, 'Copiar la conversación');
    await expect(page.getByText('Conversación copiada.')).toBeVisible();
    const copied = await clipboardText(page);
    expect(copied).toContain(SUM_TITLE);
    expect(copied).toContain(QUESTION);
  });

  test('«Más opciones» › «Descargar la conversación» baja un fichero de texto con el ejercicio y las preguntas', async ({
    page,
  }) => {
    await askTutor(page, QUESTION);

    const download = page.waitForEvent('download');
    await chooseFromMenu(page, 'Descargar la conversación');
    const file = await download;
    expect(file.suggestedFilename()).toMatch(
      /^tutor-Suma-de-los-elementos-de-un-vector-\d{4}-\d{2}-\d{2}\.txt$/,
    );
    const stream = await file.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    const text = Buffer.concat(chunks).toString('utf-8');
    expect(text).toContain(SUM_TITLE);
    expect(text).toContain(QUESTION);
  });

  test('«Copiar» de un bloque de código de la respuesta lo copia y dice «Copiado»', async ({
    page,
  }) => {
    await askTutor(page, '¿Cómo es la sintaxis del for?');
    // The example of the syntax comes in a block of its own, with its button
    const copy = conversation(page).getByRole('button', { name: 'Copiar', exact: true });
    await expect(copy).toHaveCount(1);

    await copy.click();
    await expect(conversation(page).getByRole('button', { name: 'Copiado' })).toBeVisible();
    expect(await clipboardText(page)).toContain('for (');
  });

  test('con el código demasiado largo, el chat lo dice y no deja preguntar', async ({ page }) => {
    await editor(page).click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.insertText('x'.repeat(TOO_LONG));

    const notice = page
      .getByRole('status')
      .filter({ hasText: 'El tutor solo lee código de hasta' });
    await expect(notice).toContainText('50.000 caracteres');
    await expect(hintButton(page)).toHaveAttribute('aria-disabled', 'true');

    // Shorter again, the notice goes and the tutor answers
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.insertText(SUM_CODE.partial);
    await expect(notice).toHaveCount(0);
    await askForHint(page);
  });

  test('el tutor flotante queda por encima de los resultados', async ({ page }) => {
    await page.setViewportSize(TABLET);
    await runCode(page, SUM_CODE.partial);
    await tutorToggle(page).click();
    const tutor = page.locator('#floating-tutor');
    await expect(tutor).toBeVisible();

    // A point where both are: the tutor, which floats, is what is there
    const covered = await page.evaluate(() => {
      const panel = document.querySelector('#floating-tutor')?.getBoundingClientRect();
      const list = document
        .querySelector('[aria-label="Resultados de las pruebas"]')
        ?.getBoundingClientRect();
      if (!panel || !list) return null;
      const left = Math.max(panel.left, list.left);
      const right = Math.min(panel.right, list.right);
      const top = Math.max(panel.top, list.top);
      const bottom = Math.min(panel.bottom, list.bottom);
      if (right <= left || bottom <= top) return { overlap: false, onTop: false };
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
      return { overlap: true, onTop: hit?.closest('#floating-tutor') !== null };
    });
    expect(covered).toEqual({ overlap: true, onTop: true });
  });
});
