import { expect, test, type Page } from '@playwright/test';

import { attemptUrl } from '../support/teacher';
import { MOCK_DB_KEY, startAs, switchUser, USERS } from '../support/session';
import {
  ASSIGNMENTS,
  editor,
  openExercise,
  savedCode,
  storedEvents,
  writeCode,
} from '../support/workspace';

/** EventLogger sends its batch this long after the first event (EVENT_BATCH_DELAY_MS). */
const BATCH_DELAY_MS = 5000;
const OUTSIDE = 'return numbers.reduce((a, b) => a + b, 0);';

/** Text dragged from another window or page and dropped on the editor, as the browser fires it. */
async function dropFromOutside(page: Page, text: string): Promise<void> {
  await editor(page).evaluate((area, dropped) => {
    const data = new DataTransfer();
    data.setData('text/plain', dropped);
    const box = area.getBoundingClientRect();
    area.dispatchEvent(
      new DragEvent('drop', {
        dataTransfer: data,
        clientX: box.left + 8,
        clientY: box.top + 8,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, text);
}

/** The events of Lucía's attempt, as the mock database keeps them, once the batch is sent. */
async function sentEvents(page: Page) {
  await page.clock.fastForward(BATCH_DELAY_MS);
  return storedEvents(page, USERS.student, ASSIGNMENTS.notStarted);
}

/** The id of Lucía's attempt at the exercise, in the mock database. */
function attemptId(page: Page): Promise<string> {
  return page.evaluate(
    ({ key, userId, assignmentId }) => {
      const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as {
        tables: { attempts: { id: string; userId: string; assignmentId: string }[] };
      };
      return (
        saved.tables.attempts.find(
          (attempt) => attempt.userId === userId && attempt.assignmentId === assignmentId,
        )?.id ?? ''
      );
    },
    { key: MOCK_DB_KEY, userId: USERS.student, assignmentId: ASSIGNMENTS.notStarted },
  );
}

// Text dropped on the editor (step 7.4i1): from outside it counts as pasted, and moving it inside
// does not. With the simulated data, read where the events are stored, and as the teacher sees them
test.describe('texto soltado en el editor', () => {
  test.beforeEach(async ({ page }) => {
    // The clock of the page, to jump over the 5 s of a batch
    await page.clock.install();
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
  });

  test('soltar texto arrastrado desde fuera cuenta como pegado, y moverlo dentro del editor no', async ({
    page,
  }) => {
    await dropFromOutside(page, OUTSIDE);
    await expect
      .poll(() => savedCode(page, USERS.student, ASSIGNMENTS.notStarted))
      .toContain(OUTSIDE);
    await expect
      .poll(() => sentEvents(page))
      .toEqual([
        expect.objectContaining({ type: 'paste', detail: { length: OUTSIDE.length, via: 'drop' } }),
      ]);

    // Moving a word to the end of the code, as the browser fires it: the editor starts the drag
    // with the word selected, and drops the same data on its own content, so it is a move
    await writeCode(page, 'primera\nsegunda\ntercera');
    await page.locator('.cm-line', { hasText: 'segunda' }).dblclick();
    await editor(page).evaluate((area) => {
      const data = new DataTransfer();
      const lines = area.querySelectorAll('.cm-line');
      const word = lines[1].getBoundingClientRect();
      const end = lines[2].getBoundingClientRect();
      const at = (box: DOMRect, x: number) => ({
        clientX: box.left + x,
        clientY: box.top + box.height / 2,
        bubbles: true,
        cancelable: true,
        dataTransfer: data,
      });
      area.dispatchEvent(new DragEvent('dragstart', at(word, 20)));
      area.dispatchEvent(new DragEvent('drop', at(end, end.width - 2)));
    });
    await expect
      .poll(() => savedCode(page, USERS.student, ASSIGNMENTS.notStarted))
      .toBe('primera\n\ntercerasegunda');
    expect(await sentEvents(page)).toHaveLength(1);
  });

  test('el docente lee en la línea temporal del intento «Soltó N caracteres arrastrados»', async ({
    page,
  }) => {
    await dropFromOutside(page, OUTSIDE);
    await expect.poll(() => sentEvents(page)).toHaveLength(1);
    const id = await attemptId(page);

    await switchUser(page, USERS.teacher);
    await page.goto(attemptUrl(id));
    await expect(page.getByText(`Soltó ${OUTSIDE.length} caracteres arrastrados`)).toBeVisible();
  });
});
