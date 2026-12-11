import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { lastToolResult, runScreenTool, simulate } from '../support/dev-toolbar';
import { startAs, USERS } from '../support/session';
import {
  BLOCKS,
  blocksUrl,
  expectLiveLoaded,
  GROUPS,
  liveUrl,
  queuedStudent,
  repeatableRandom,
} from '../support/teacher';

const TITLE = 'Convertir un título en slug';
const BLOCK = 'Tema 1: Validación de formularios';

/** The exercises of a block of Bloques, a list named by its title. */
function exercisesOf(page: Page, block: string) {
  return page.getByRole('list', { name: block, exact: true }).getByRole('link');
}

/** The tool as an agent of the browser asks to assign `TITLE` to the first block of the web group. */
async function askToAssign(page: Page) {
  await runScreenTool(
    page,
    'assignExercise',
    { exercise: TITLE, block: 'tema 1' },
    { wait: false },
  );
  const dialog = page.getByRole('dialog', { name: '¿Asignar este ejercicio?' });
  await expect(dialog).toBeVisible();
  return dialog;
}

// The tools of the teacher's area (step 7.4l, D-173), run from the inspector of the dev toolbar as an
// agent of the browser would through WebMCP, with the simulated data
test.describe('herramientas del docente', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await repeatableRandom(page);
    await startAs(page, USERS.teacher);
  });

  test('«assignExercise» abre «¿Asignar este ejercicio?» y «Asignar» lo deja al final del bloque', async ({
    page,
  }) => {
    await page.goto(blocksUrl(GROUPS.web));
    await expect(exercisesOf(page, BLOCK)).toHaveCount(3);

    const dialog = await askToAssign(page);
    await expect(dialog).toContainText(
      `Un asistente pide añadir «${TITLE}» al final del bloque «${BLOCK}» de 1.º DAW A · Desarrollo web en entorno cliente.`,
    );

    await dialog.getByRole('button', { name: 'Asignar' }).click();
    await expect(page.getByText('1 ejercicio añadido')).toBeVisible();
    await expect(exercisesOf(page, BLOCK)).toHaveCount(4);
    await expect(exercisesOf(page, BLOCK).last()).toHaveText(TITLE);
    expect(JSON.parse(await lastToolResult(page))).toMatchObject({
      assigned: true,
      exercise: TITLE,
      block: BLOCK,
    });
  });

  test('«Cancelar» no cambia nada y la herramienta lo dice', async ({ page }) => {
    await page.goto(blocksUrl(GROUPS.web));
    await expect(exercisesOf(page, BLOCK)).toHaveCount(3);

    const dialog = await askToAssign(page);
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(exercisesOf(page, BLOCK)).toHaveCount(3);
    expect(JSON.parse(await lastToolResult(page))).toEqual({
      assigned: false,
      note: 'The teacher did not confirm it: nothing changed.',
    });
  });

  test('«getStuckStudents» nombra a quien se atascó, con su motivo', async ({ page }) => {
    await page.goto(liveUrl(GROUPS.web, BLOCKS.validation));
    await expectLiveLoaded(page);
    await simulate(page, 'Atascar a un alumno');
    const student = await queuedStudent(page);

    const answer = JSON.parse(await runScreenTool(page, 'getStuckStudents')) as {
      group: string;
      students: { student: string; exercise: string; reason: { kind: string; failures: number } }[];
    }[];
    const web = answer.find(
      ({ group }) => group === '1.º DAW A · Desarrollo web en entorno cliente',
    );
    expect(web?.students).toHaveLength(1);
    expect(web?.students[0]).toMatchObject({
      student,
      exercise: 'Validar un correo electrónico',
      reason: { kind: 'stuck_failures', failures: 4 },
    });
  });

  test('«openTeacherPage» con un alumno abre su ficha', async ({ page }) => {
    await page.goto(APP_PATHS.teacher.live);
    await expectLiveLoaded(page);

    const answer = JSON.parse(
      await runScreenTool(page, 'openTeacherPage', { to: 'student', student: 'aya' }),
    ) as { opened: string; student: string };
    expect(answer).toEqual({ opened: 'student', student: 'Aya Benali Haddad' });
    await expect(page.getByRole('heading', { level: 1, name: 'Aya Benali Haddad' })).toBeVisible();
    await expect(page).toHaveURL(/\/docente\/alumnos\/10000000-0000-4000-8000-000000000013/);
  });
});
