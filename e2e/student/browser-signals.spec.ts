import { expect, test, type Page } from '@playwright/test';

import { failNextRequest } from '../support/dev-toolbar';
import { SLOW_LATENCY, startAs, USERS } from '../support/session';
import {
  ASSIGNMENTS,
  editor,
  exercisePath,
  hideTab,
  openExercise,
  pasteIntoEditor,
  savedCode,
  storedEvents,
  SUM_CODE,
  SUM_TITLE,
  windowFocus,
  writeCode,
} from '../support/workspace';

/** Room to wait with the slow latency, a few requests of up to 3 s each. */
const SLOW_LOAD_MS = 15_000;

/** An absence shorter than this is not recorded (MIN_AWAY_MS of browser-signals.ts). */
const MIN_AWAY_MS = 2000;
/** EventLogger sends its batch this long after the first event (EVENT_BATCH_DELAY_MS). */
const BATCH_DELAY_MS = 5000;
const STUDENT = USERS.student;

/** The events of Lucía's attempt at the exercise under test. */
function events(page: Page, assignment: string = ASSIGNMENTS.notStarted) {
  return storedEvents(page, STUDENT, assignment);
}

/** The types of those events, oldest first. */
async function eventTypes(page: Page, assignment?: string): Promise<string[]> {
  return (await events(page, assignment)).map(({ type }) => type);
}

// The signals only the browser knows (ficha 03, step 1.6, D-031), with the simulated data: nothing
// changes on the screen, so they are read where they are stored, without axe
test.describe('señales del navegador', () => {
  test.beforeEach(async ({ page }) => {
    // The clock of the page, to jump over the 2 s of an absence and the 5 s of a batch
    await page.clock.install();
  });

  test('pegar texto de fuera registra «paste» con su longitud; una línea del propio código, no', async ({
    page,
  }) => {
    await startAs(page, STUDENT);
    await openExercise(page, ASSIGNMENTS.notStarted);
    const outside = 'return numbers.reduce((a, b) => a + b, 0);';
    await pasteIntoEditor(page, outside);
    await page.clock.fastForward(BATCH_DELAY_MS);
    await expect
      .poll(() => events(page))
      .toEqual([expect.objectContaining({ type: 'paste', detail: { length: outside.length } })]);

    await pasteIntoEditor(page, outside);
    await page.clock.fastForward(BATCH_DELAY_MS);
    await expect(editor(page)).toContainText(outside + outside);
    expect(await eventTypes(page)).toEqual(['paste']);
  });

  test('perder el foco menos de 2 s no registra nada; más, «focus_lost» y al volver «focus_gained» con lo que duró', async ({
    page,
  }) => {
    await startAs(page, STUDENT);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await windowFocus(page, 'blur');
    await page.clock.fastForward(MIN_AWAY_MS - 500);
    await windowFocus(page, 'focus');
    await page.clock.fastForward(BATCH_DELAY_MS);
    expect(await eventTypes(page)).toEqual([]);

    const away = MIN_AWAY_MS + 3000;
    await windowFocus(page, 'blur');
    await page.clock.fastForward(away);
    await windowFocus(page, 'focus');
    await page.clock.fastForward(BATCH_DELAY_MS);
    await expect.poll(() => eventTypes(page)).toEqual(['focus_lost', 'focus_gained']);
    const [, gained] = await events(page);
    expect(gained?.detail?.['awayMs']).toBeGreaterThanOrEqual(away);
  });

  test('ocultar la pestaña registra la salida y la envía al momento', async ({ page }) => {
    await startAs(page, STUDENT);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await hideTab(page);
    await expect.poll(() => eventTypes(page)).toEqual(['focus_lost']);
  });

  test('en un intento entregado no se registra nada', async ({ page }) => {
    await startAs(page, STUDENT);
    await openExercise(page, ASSIGNMENTS.submitted);
    const before = await events(page, ASSIGNMENTS.submitted);
    await pasteIntoEditor(page, 'console.log(1);');
    await windowFocus(page, 'blur');
    await page.clock.fastForward(MIN_AWAY_MS + 1000);
    await windowFocus(page, 'focus');
    await hideTab(page);
    await page.clock.fastForward(BATCH_DELAY_MS);
    expect(await events(page, ASSIGNMENTS.submitted)).toEqual(before);
  });

  test('si falla el envío por la red, el lote llega en el reintento', async ({ page }) => {
    await startAs(page, STUDENT);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await failNextRequest(page, 'Sin conexión');
    await pasteIntoEditor(page, 'let total = 0;');
    await page.clock.fastForward(BATCH_DELAY_MS);
    // The paste saves the code too, so the failure may fall on the save or on the batch: either
    // way, the event ends up stored
    await page.clock.fastForward(BATCH_DELAY_MS);
    await expect.poll(() => eventTypes(page)).toEqual(['paste']);
  });
});

// Without the clock of the page: the slow latency of the mock data needs real time
test.describe('señales del navegador al cerrar sesión', () => {
  test('cerrar sesión con la red lenta justo después de escribir conserva el código', async ({
    page,
  }) => {
    await startAs(page, STUDENT, { latency: SLOW_LATENCY });
    await page.goto(exercisePath(ASSIGNMENTS.notStarted));
    // Several slow requests in a row before the exercise shows: more than the 5 s of expect
    await expect(page.getByRole('heading', { level: 1, name: SUM_TITLE })).toBeVisible({
      timeout: SLOW_LOAD_MS,
    });
    await writeCode(page, SUM_CODE.partial);
    await page.getByRole('button', { name: 'Menú de usuario' }).click();
    await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: SLOW_LOAD_MS });
    expect(await savedCode(page, STUDENT, ASSIGNMENTS.notStarted)).toBe(SUM_CODE.partial);
  });
});
