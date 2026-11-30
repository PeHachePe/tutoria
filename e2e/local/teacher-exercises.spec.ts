import { expect, test, type Browser, type Page, type Request } from '@playwright/test';

import { TEACHER_ID } from '../../src/app/data/mock/fixtures/users';
import { SAMPLE_CODE } from '../../src/app/data/mock/fixtures/activity';
import {
  callApi,
  LOCAL_API,
  LOCAL_STUDENTS,
  signInLocal,
  signInTeacherLocal,
} from '../support/local';
import { blocksUrl, EXERCISES, exerciseUrl, GROUPS } from '../support/teacher';
import { conversation, hintButton, questionField } from '../support/tutor';
import { editor, runCode } from '../support/workspace';

/** The title of the exercise of another teacher, which Marta only reads. */
const FOREIGN_TITLE = 'Quitar los repetidos';

/** «Construir una cadena de consulta», Marta's: its code half done (activity.ts). */
const PARTIAL_CODE = SAMPLE_CODE[10].partial;

/** The tables a try would write in if it were a real attempt. */
const ATTEMPT_TABLES = /\/rest\/v1\/(attempt|tutor_interaction|process_event)\b/;

/** A second browser, with the options of the project (base URL, locale…). */
async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ ...test.info().project.use });
  return context.newPage();
}

/** Opens the form of Marta's exercise with nobody on it, and «Probar como alumno» on it. */
async function openTryout(page: Page): Promise<void> {
  await page.goto(exerciseUrl(EXERCISES.unstarted));
  await expect(page.getByRole('heading', { level: 1, name: 'Editar el ejercicio' })).toBeVisible();
  await page.getByRole('button', { name: 'Probar como alumno' }).click();
  await expect(editor(page)).toBeVisible();
}

/** The positions of a list of rows of the REST API, as numbers. */
function positionsOf(body: unknown): number[] {
  return (body as { position: number }[]).map(({ position }) => position);
}

// The exercises and blocks of the teacher against local Supabase (rows 4.3, 4.3b and 4.3e): what
// only the database and the Edge Functions decide
test.describe('ejercicios y bloques contra Supabase local', () => {
  test('un docente no puede guardar el ejercicio de otro', async ({ page }) => {
    await signInTeacherLocal(page);
    await page.goto(exerciseUrl(EXERCISES.foreign));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Ejercicio de otro docente' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar los cambios' })).toHaveCount(0);

    // Not even skipping the interface: the database refuses it
    const saved = await callApi(page, 'rest/v1/rpc/save_exercise', {
      method: 'POST',
      body: {
        target_exercise_id: EXERCISES.foreign,
        fields: {
          title: 'Cambiado por otro docente',
          statement: 'Escribe `unique(values)`.',
          difficulty: 'initial',
          topics: [],
          source_locale: 'es',
          translations: {},
          function_name: 'unique',
          parameters: ['values'],
          max_repeated_failures: 3,
          max_idle_minutes: 4,
        },
        tests: [{ input: [[1, 1]], expected_output: [1], is_hidden: false }],
        subject_ids: [],
      },
    });
    expect(saved.status).toBeGreaterThanOrEqual(400);
    const read = await callApi(page, `rest/v1/exercise?id=eq.${EXERCISES.foreign}&select=title`);
    expect(read.body).toEqual([{ title: FOREIGN_TITLE }]);
  });

  test('el tutor en vista previa no deja filas, y a un alumno le responde 403', async ({
    page,
    browser,
  }) => {
    test.slow();
    await signInTeacherLocal(page);
    const writes: string[] = [];
    page.on('request', (request: Request) => {
      if (request.method() !== 'GET' && ATTEMPT_TABLES.test(request.url())) {
        writes.push(`${request.method()} ${request.url()}`);
      }
    });
    await openTryout(page);
    await runCode(page, PARTIAL_CODE);
    const asked = page.waitForRequest(`${LOCAL_API}/functions/v1/tutor`);
    await hintButton(page).click();
    const preview = (await asked).postDataJSON() as Record<string, unknown>;
    await (await asked).response();

    // Nothing of the try reaches the tables of the attempts, and Marta has none
    expect(writes).toEqual([]);
    const attempts = await callApi(page, `rest/v1/attempt?user_id=eq.${TEACHER_ID}&select=id`);
    expect(attempts.body).toEqual([]);

    // The same request, from a student who skips the interface
    const student = await newPage(browser);
    await signInLocal(student, LOCAL_STUDENTS.previewRefused);
    const refused = await callApi(student, 'functions/v1/tutor', {
      method: 'POST',
      body: { ...preview, requestId: crypto.randomUUID() },
    });
    expect(refused.status).toBe(403);
    await student.context().close();
  });

  test('el tutor usa los parámetros del ejercicio, tal como están en el formulario, en el esqueleto', async ({
    page,
  }) => {
    test.slow();
    await signInTeacherLocal(page);
    await page.goto(exerciseUrl(EXERCISES.unstarted));
    // A name only this form has: the skeleton can take it from nowhere else
    await page.getByRole('textbox', { name: 'Parámetros' }).fill('searchFilters');
    await page.getByRole('button', { name: 'Probar como alumno' }).click();
    await expect(editor(page)).toBeVisible();

    const answered = page.waitForResponse(`${LOCAL_API}/functions/v1/tutor`);
    await questionField(page).fill('No me acuerdo de cómo se empieza una función');
    await questionField(page).press('Enter');
    // The tutor needs the key of the AI provider in supabase/functions/.env, which the CI lacks
    test.skip(
      !(await answered).ok(),
      'El tutor no responde: falta la clave de IA de supabase/functions/.env',
    );
    await expect(conversation(page).locator('time')).toHaveCount(2);
    // Stuck twice in a row: the empty skeleton, written by the server (2.5d)
    await questionField(page).fill('No sé ni cómo empezar, no me acuerdo de nada');
    await questionField(page).press('Enter');
    await expect(conversation(page).locator('time')).toHaveCount(4, { timeout: 30_000 });
    await expect(conversation(page)).toContainText('function toQueryString(searchFilters)');
  });

  test('dos pestañas reordenando a la vez no dejan posiciones repetidas', async ({ page }) => {
    await signInTeacherLocal(page);
    // The same session in a second tab, as a teacher with Bloques open twice
    const other = await page.context().newPage();
    for (const tab of [page, other]) {
      await tab.goto(blocksUrl(GROUPS.web));
      await expect(tab.getByRole('list', { name: 'Bloques del grupo' })).toBeVisible();
    }
    const titles = (tab: Page) =>
      tab.getByRole('list', { name: 'Bloques del grupo' }).getByRole('heading', { level: 2 });
    const blocks = await titles(page).allTextContents();

    // Each tab moves a different block, from the order it has, at the same time
    await page.getByRole('button', { name: `Acciones del bloque «${blocks[0].trim()}»` }).click();
    await other
      .getByRole('button', { name: `Acciones del bloque «${blocks.at(-1)?.trim()}»` })
      .click();
    await Promise.all([
      page.getByRole('menuitem', { name: 'Bajar' }).click(),
      other.getByRole('menuitem', { name: 'Subir' }).click(),
    ]);
    // Both writes are done before reading
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(other.getByRole('menu')).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    await other.waitForLoadState('networkidle');

    const stored = await callApi(
      page,
      `rest/v1/class_block?group_id=eq.${GROUPS.web}&select=position&order=position`,
    );
    const positions = positionsOf(stored.body);
    expect(positions).toHaveLength(blocks.length);
    expect(new Set(positions).size).toBe(blocks.length);

    // After a reload, both tabs show the same order, with every block
    await page.reload();
    await other.reload();
    await expect(titles(page)).toHaveCount(blocks.length);
    const order = await titles(page).allTextContents();
    await expect(titles(other)).toHaveText(order);
    expect([...order].sort()).toEqual([...blocks].sort());
  });
});
