import { expect, type Locator, type Page } from '@playwright/test';

import { SAMPLE_CODE } from '../../src/app/data/mock/fixtures/activity';
import { fixtureId } from '../../src/app/data/mock/fixtures/fixture-id';
import { MOCK_DB_KEY } from './session';

/**
 * Assignments of Lucía (`USERS.student`) in 1.º DAW A, programación básica, as the seed leaves them.
 * The workspace opens an assignment, not an exercise (2.5c).
 */
export const ASSIGNMENTS = {
  /** «Contar números pares», Tema 1: two attempts, both submitted; the attempt selector. */
  twoAttempts: fixtureId('assignment', 1),
  /** «Suma de los elementos de un vector», Tema 2: submitted, the model of the statements (2.5). */
  submitted: fixtureId('assignment', 3),
  /** «Invertir un vector», Tema 3: submitted, with a question to the tutor; to practise again. */
  withConversation: fixtureId('assignment', 5),
  /** «Buscar la primera aparición de un valor», Tema 4: passed, ready to submit. */
  passed: fixtureId('assignment', 8),
  /** «Suma de los elementos de un vector» again, in «Recuperación del tema 2»: not started yet. */
  notStarted: fixtureId('assignment', 503),
  /** «Máximo de un vector», after the one above in the same block: its «Siguiente ejercicio». */
  nextOfNotStarted: fixtureId('assignment', 504),
  /** «Tabla de multiplicar» in «Recuperación del tema 2», hidden from the class: no access. */
  hidden: fixtureId('assignment', 502),
  /** «Año bisiesto», Tema 5: not started, in a block of its own subject. */
  leapYear: fixtureId('assignment', 11),
} as const;

/** The title of «Suma de los elementos de un vector», the exercise of `notStarted` and `submitted`. */
export const SUM_TITLE = 'Suma de los elementos de un vector';

/** Its code as the seed writes it: `partial` leaves `total` undefined (NaN), `solved` passes. */
export const SUM_CODE = SAMPLE_CODE[3];

/** An infinite loop, which the sandbox cuts in «Tiempo agotado» (D-042). */
export const INFINITE_LOOP = 'function sum(numbers) {\n  while (true) {}\n}\n';

/** The card of an exercise in the catalog, with its status and its link («Empezar», «Continuar»…). */
export function exerciseCard(page: Page, title: string): Locator {
  return page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { level: 3, name: title, exact: true }) });
}

/** The URL of the workspace for an assignment. */
export function exercisePath(assignmentId: string, attempt?: number): string {
  return `/alumno/ejercicio/${assignmentId}${attempt ? `?intento=${attempt}` : ''}`;
}

/** Opens the workspace of an assignment and waits for its title. */
export async function openExercise(
  page: Page,
  assignmentId: string,
  title = SUM_TITLE,
): Promise<void> {
  await page.goto(exercisePath(assignmentId));
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

/** The editor, the text area named «Código» (D-029). */
export function editor(page: Page): Locator {
  return page.getByRole('textbox', { name: 'Código' });
}

/**
 * Replaces the whole code of the editor, as one paste-free input: `insertText` skips the closing
 * brackets and the indentation CodeMirror adds when typing key by key.
 */
export async function writeCode(page: Page, code: string): Promise<void> {
  const area = editor(page);
  await area.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(code);
}

/** «Ejecutar pruebas», whatever it says while it runs. */
export function runButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Ejecutar pruebas|Ejecutando…)$/ });
}

/** «Entregar», whatever it says while it submits. */
export function submitButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Entregar|Entregando…)$/ });
}

/** The group with the results of the last run. */
export function results(page: Page): Locator {
  return page.getByRole('group', { name: 'Resultados de las pruebas' });
}

/**
 * The lines of the editor marked as the error of the last run (2.4). Only the colour says it, which
 * has no role or name to look for: the results name the line in words, and this checks the mark is
 * where they say.
 */
export function errorLines(page: Page): Locator {
  return page.locator('.cm-line.bg-error-container\\/60');
}

/** Writes the code, runs the tests and waits for the results. */
export async function runCode(page: Page, code: string): Promise<void> {
  await writeCode(page, code);
  await runButton(page).click();
  await expect(page.getByRole('button', { name: 'Ejecutar pruebas' })).toBeEnabled();
  await expect(results(page)).toBeVisible();
  // Moves the pointer off the button, as anyone going on does: left on it, its tooltip stays open
  // and, with the fonts of the CI, covers the buttons of the results, so a click there never lands
  await page.mouse.move(0, 0);
}

/** Solves the exercise and submits it through its dialog, and waits for the submitted note. */
export async function solveAndSubmit(page: Page, code = SUM_CODE.solved): Promise<void> {
  await runCode(page, code);
  await expect(results(page)).toContainText('Todas superadas');
  await submitButton(page).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Entregar' }).click();
  await expect(page.getByText(/Entregado el \d/)).toBeVisible();
}

/** An event of the process as the mock data stores it (data/process-event.ts). */
export interface StoredEvent {
  readonly type: string;
  readonly timestamp: string;
  readonly detail: Record<string, unknown> | null;
}

/**
 * The events stored for the latest attempt of `userId` at an assignment, oldest first, read from
 * the mock database: the student sees nothing of them (1.6), and «Últimos eventos» of the dev
 * toolbar does not show their detail.
 */
export function storedEvents(
  page: Page,
  userId: string,
  assignmentId: string,
): Promise<StoredEvent[]> {
  return page.evaluate(
    ({ key, userId, assignmentId }) => {
      interface Tables {
        attempts: { id: string; userId: string; assignmentId: string; number: number }[];
        events: (StoredEvent & { attemptId: string })[];
      }
      const saved = localStorage.getItem(key);
      if (!saved) return [];
      const { tables } = JSON.parse(saved) as { tables: Tables };
      const attempt = tables.attempts
        .filter((row) => row.userId === userId && row.assignmentId === assignmentId)
        .sort((a, b) => b.number - a.number)[0];
      return tables.events
        .filter((event) => event.attemptId === attempt?.id)
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
        .map(({ type, timestamp, detail }) => ({ type, timestamp, detail }));
    },
    { key: MOCK_DB_KEY, userId, assignmentId },
  );
}

/** The code saved in the latest attempt of `userId` at an assignment, in the mock database. */
export function savedCode(page: Page, userId: string, assignmentId: string): Promise<string> {
  return page.evaluate(
    ({ key, userId, assignmentId }) => {
      const saved = localStorage.getItem(key);
      const attempts = saved
        ? (
            JSON.parse(saved) as {
              tables: {
                attempts: {
                  userId: string;
                  assignmentId: string;
                  number: number;
                  currentCode: string;
                }[];
              };
            }
          ).tables.attempts
        : [];
      return (
        attempts
          .filter((row) => row.userId === userId && row.assignmentId === assignmentId)
          .sort((a, b) => b.number - a.number)[0]?.currentCode ?? ''
      );
    },
    { key: MOCK_DB_KEY, userId, assignmentId },
  );
}

/** Pastes text into the editor as the clipboard would, without touching the real clipboard. */
export async function pasteIntoEditor(page: Page, text: string): Promise<void> {
  await editor(page).click();
  await editor(page).evaluate((area, pasted) => {
    const data = new DataTransfer();
    data.setData('text/plain', pasted);
    area.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, text);
}

/** The window loses the focus (another app) or gets it back, as the browser tells the page. */
export function windowFocus(page: Page, event: 'blur' | 'focus'): Promise<void> {
  return page.evaluate((type) => {
    window.dispatchEvent(new Event(type));
  }, event);
}

/** The tab is hidden (another tab, the phone locked): the browser fires `visibilitychange`. */
export function hideTab(page: Page): Promise<void> {
  return page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
}
