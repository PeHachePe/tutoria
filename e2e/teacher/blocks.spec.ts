import { expect, test, type Locator, type Page } from '@playwright/test';

import { APP_PATHS, STUDENT_PARAMS } from '../../src/app/core/app-paths';
import { fixtureId } from '../../src/app/data/mock/fixtures/fixture-id';
import { DAW_ENGLISH_GROUP_ID, DAW_STUDENT_IDS } from '../../src/app/data/mock/fixtures/users';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { expectNoPageScroll, VIEWPORTS } from '../support/layout';
import { type SeedVariant, startAs, switchUser, USERS } from '../support/session';
import { bankUrl, blocksUrl, GROUPS } from '../support/teacher';

/** The blocks of 1.º DAW A, Desarrollo web, in their order in the seed. */
const WEB_BLOCKS = [
  'Tema 1: Validación de formularios',
  'Tema 2: URL y peticiones',
  'Tema 3: Textos de la interfaz',
  'Tema 4: Datos de la tienda',
] as const;

/** «Bloques del grupo», a card per block. */
function blockList(page: Page): Locator {
  return page.getByRole('list', { name: 'Bloques del grupo' });
}

/** The titles of the blocks, in their order. */
function blockTitles(page: Page): Locator {
  return blockList(page).getByRole('heading', { level: 2 });
}

/** The card of a block, by its title. */
function block(page: Page, title: string): Locator {
  return blockList(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { level: 2, name: title, exact: true }) });
}

/** The exercises of a block, a list named by its title, each as a link to its form. */
function exercisesOf(page: Page, title: string): Locator {
  return page.getByRole('list', { name: title, exact: true }).getByRole('link');
}

/** Opens a menu by the name of its button, in the page or in a part of it, and returns it. */
async function openMenu(
  page: Page,
  button: string,
  within: Page | Locator = page,
): Promise<Locator> {
  await within.getByRole('button', { name: button, exact: true }).click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  return menu;
}

/** Opens the blocks of 1.º DAW A, Desarrollo web, and waits for them. */
async function openWebBlocks(page: Page): Promise<void> {
  await page.goto(blocksUrl(GROUPS.web));
  await expect(blockTitles(page)).toHaveText([...WEB_BLOCKS]);
}

/**
 * Drags with the mouse in small steps, as the CDK needs to notice a drag: from the middle of a
 * handle to a little past the middle of the target, in the direction of the move.
 */
async function drag(page: Page, handle: Locator, target: Locator): Promise<void> {
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('Nada que arrastrar');
  const [x, y] = [from.x + from.width / 2, from.y + from.height / 2];
  const toY = to.y + to.height / 2 + (to.y > from.y ? to.height / 4 : -to.height / 4);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + (toY > y ? 8 : -8), { steps: 4 });
  await page.mouse.move(x, toY, { steps: 20 });
  await page.mouse.up();
}

// Bloques (ficha 08, step 4.3b) and what a student of the group sees, with the simulated data
test.describe('bloques', () => {
  test(
    'accesibilidad: con datos, con cada diálogo y con un menú abierto, en cada ancho',
    A11Y,
    async ({ page }) => {
      test.slow();
      await startAs(page, USERS.teacher);
      await openWebBlocks(page);
      const first = WEB_BLOCKS[0];
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `con datos, ${name}`);
        // 1.8: no screen of the teacher scrolls sideways on a phone
        await expectNoPageScroll(page, `con datos, ${name}`, { vertical: false });

        const menu = await openMenu(page, `Acciones del bloque «${first}»`);
        await expectNoAxeViolations(page, `menú del bloque, ${name}`);
        await menu.getByRole('menuitem', { name: 'Fecha de entrega para todo el bloque' }).click();
        let dialog = page.getByRole('dialog', { name: 'Fecha de entrega' });
        await expect(dialog).toBeVisible();
        await expectNoAxeViolations(page, `fecha de entrega, ${name}`);
        await dialog.getByRole('button', { name: 'Cancelar' }).click();

        await block(page, first).getByRole('button', { name: 'Añadir ejercicios' }).click();
        dialog = page.getByRole('dialog', { name: 'Añadir ejercicios' });
        await expect(dialog.getByRole('option').first()).toBeVisible();
        await expectNoAxeViolations(page, `añadir ejercicios, ${name}`);
        await dialog.getByRole('button', { name: 'Cancelar' }).click();

        await page.getByRole('button', { name: 'Nuevo bloque' }).click();
        dialog = page.getByRole('dialog', { name: 'Nuevo bloque' });
        await expect(dialog).toBeVisible();
        await expectNoAxeViolations(page, `nuevo bloque, ${name}`);
        await dialog.getByRole('button', { name: 'Cancelar' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }

      // «Asignar a un bloque…», from the bank
      await page.goto(bankUrl());
      await page.getByRole('button', { name: 'Acciones de «Contar números pares»' }).click();
      await page.getByRole('menuitem', { name: 'Asignar a un bloque…' }).click();
      await expect(page.getByRole('dialog', { name: 'Asignar a un bloque' })).toBeVisible();
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await expectNoAxeViolations(page, `asignar desde el banco, ${name}`);
      }
    },
  );

  test('accesibilidad: un grupo sin bloques y un docente sin grupos', A11Y, async ({ page }) => {
    // The administration sees every group, also the split of another teacher without blocks
    await startAs(page, USERS.admin);
    await page.goto(blocksUrl(DAW_ENGLISH_GROUP_ID));
    await expect(page.getByText('Este grupo todavía no tiene bloques')).toBeVisible();
    await expectNoAxeViolations(page, 'sin bloques');

    await switchUser(page, USERS.teacherWithoutGroups);
    await page.goto(blocksUrl());
    await expect(page.getByText('Todavía no tienes grupos')).toBeVisible();
    await expectNoAxeViolations(page, 'sin grupos');
  });

  test('crear un bloque, añadirle ejercicios y ordenarlo con «Subir», «Bajar» y arrastrando', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await openWebBlocks(page);
    await page.getByRole('button', { name: 'Nuevo bloque' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo bloque' });
    await dialog
      .getByRole('textbox', { name: 'Título', exact: true })
      .fill('Repaso de la evaluación');
    await dialog.getByRole('button', { name: 'Crear el bloque' }).click();
    await expect(page.getByText('Bloque creado')).toBeVisible();
    // At the end, with the focus on its title
    await expect(blockTitles(page)).toHaveText([...WEB_BLOCKS, 'Repaso de la evaluación']);
    await expect(blockTitles(page).last()).toBeFocused();
    await expect(block(page, 'Repaso de la evaluación')).toContainText('Sin ejercicios');

    await block(page, 'Repaso de la evaluación')
      .getByRole('button', { name: 'Añadir ejercicios' })
      .click();
    const add = page.getByRole('dialog', { name: 'Añadir ejercicios' });
    await add.getByRole('option', { name: /Contraseña segura/ }).click();
    await add.getByRole('option', { name: /Total del carrito/ }).click();
    await add.getByRole('button', { name: 'Añadir 2 ejercicios' }).click();
    await expect(page.getByText('2 ejercicios añadidos')).toBeVisible();
    await expect(exercisesOf(page, 'Repaso de la evaluación')).toHaveText([
      'Contraseña segura',
      'Total del carrito',
    ]);

    // «Subir» and «Bajar» move a block one place, and say where it went
    const menu = await openMenu(page, 'Acciones del bloque «Repaso de la evaluación»');
    await menu.getByRole('menuitem', { name: 'Subir' }).click();
    await expect(blockTitles(page)).toHaveText([
      ...WEB_BLOCKS.slice(0, 3),
      'Repaso de la evaluación',
      WEB_BLOCKS[3],
    ]);
    // «Total del carrito» is also in «Tema 4»: the one of this block
    const review = block(page, 'Repaso de la evaluación');
    await (
      await openMenu(page, 'Acciones de «Total del carrito»', review)
    )
      .getByRole('menuitem', { name: 'Subir' })
      .click();
    await expect(exercisesOf(page, 'Repaso de la evaluación')).toHaveText([
      'Total del carrito',
      'Contraseña segura',
    ]);

    // Dragging, by its handle, over the first block. The handle is only for the mouse, out of the
    // accessibility tree (7.1d): the first one of the block is its own
    await drag(
      page,
      block(page, 'Repaso de la evaluación').getByTestId('drag-handle').first(),
      block(page, WEB_BLOCKS[0]).getByRole('heading', { level: 2 }),
    );
    await expect(blockTitles(page)).toHaveText(['Repaso de la evaluación', ...WEB_BLOCKS]);
    // It stays after a reload: it was saved
    await page.reload();
    await expect(blockTitles(page).first()).toHaveText('Repaso de la evaluación');
  });

  test('la fecha de entrega de todo el bloque la ve un alumno del grupo en su catálogo', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await openWebBlocks(page);
    const title = WEB_BLOCKS[0];
    const menu = await openMenu(page, `Acciones del bloque «${title}»`);
    await menu.getByRole('menuitem', { name: 'Fecha de entrega para todo el bloque' }).click();
    const dialog = page.getByRole('dialog', { name: 'Fecha de entrega' });
    await dialog.getByRole('textbox', { name: 'Día' }).fill('18/06/2027');
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Fecha de entrega guardada en todo el bloque')).toBeVisible();
    for (const exercise of await exercisesOf(page, title).allTextContents()) {
      await expect(
        page.getByRole('button', { name: `Fecha de entrega de «${exercise.trim()}»:` }),
      ).toContainText('18 jun');
    }

    await switchUser(page, USERS.student);
    await page.goto(`${APP_PATHS.student.catalog}?${STUDENT_PARAMS.group}=${GROUPS.web}`);
    const cards = page.getByRole('listitem').filter({ hasText: 'Contraseña segura' });
    await expect(cards).toContainText('Entrega:');
    await expect(cards).toContainText('18 jun');
  });

  test('ocultar un bloque: el alumno deja de verlo', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await openWebBlocks(page);
    const title = WEB_BLOCKS[1];
    await block(page, title).getByRole('switch', { name: 'Visible' }).click();
    await expect(block(page, title)).toContainText('Oculto para los alumnos');

    await switchUser(page, USERS.student);
    await page.goto(`${APP_PATHS.student.catalog}?${STUDENT_PARAMS.group}=${GROUPS.web}`);
    await expect(
      page.getByRole('heading', { level: 2, name: new RegExp(WEB_BLOCKS[0]) }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: new RegExp(title) })).toHaveCount(0);
  });

  test('quitar un ejercicio y «Deshacer»; lo empezado no se borra', async ({ page }) => {
    await startAs(page, USERS.teacher);
    await openWebBlocks(page);
    const title = WEB_BLOCKS[0];
    const before = await exercisesOf(page, title).allTextContents();

    let menu = await openMenu(page, 'Acciones de «Contraseña segura»');
    await menu.getByRole('menuitem', { name: 'Quitar del bloque' }).click();
    await expect(exercisesOf(page, title)).not.toContainText(['Contraseña segura']);
    await page.getByRole('button', { name: 'Deshacer' }).click();
    // Back in its place
    await expect(exercisesOf(page, title)).toHaveText(before);

    // «Validar un correo electrónico» has attempts: it is hidden, not removed, and so is the block
    menu = await openMenu(page, 'Acciones de «Validar un correo electrónico»');
    await expect(
      menu.getByRole('menuitem', { name: 'Quitar (ya tiene intentos: ocúltalo)' }),
    ).toBeDisabled();
    await page.keyboard.press('Escape');
    menu = await openMenu(page, `Acciones del bloque «${title}»`);
    await expect(menu.getByRole('menuitem', { name: 'Borrar (ya tiene intentos)' })).toBeDisabled();
  });
});

/**
 * The deadlines of the seed are in Nov 2026 and the reminder of Bloques only looks 14 days around
 * now, so these tests set the clock of the page to Wed 25 Nov 2026, noon: «Tema 5» of Programación
 * is due on Fri 27 (in 2 days), «Recuperación del tema 2» on Fri 20 (5 days ago) and «Tema 4» on 6 Nov (19 days ago).
 */
const REMINDER_NOW = new Date('2026-11-25T12:00:00+01:00');
const TEMA_5 = 'Tema 5: Funciones con números';
const TEMA_4 = 'Tema 4: Cadenas y formato';
const RECOVERY = 'Recuperación del tema 2';
const DUE_TEMA_5 = '2026-11-27T22:59:00.000Z';

/**
 * The seed where the first `count` students of 1.º DAW A have submitted, on time, every exercise
 * of «Tema 5», so the reminder of its date has someone to count.
 */
function submittedTema5(count: number): SeedVariant {
  return (tables) => {
    const due = tables.assignments.filter(
      (assignment) => assignment.groupId === GROUPS.basic && assignment.dueAt === DUE_TEMA_5,
    );
    const attempts = due.flatMap((assignment, row) =>
      DAW_STUDENT_IDS.slice(0, count).map((userId, column) => ({
        id: fixtureId('attempt', 9000 + row * 100 + column),
        exerciseId: assignment.exerciseId,
        userId,
        assignmentId: assignment.id,
        number: 1,
        currentCode: 'return 1;',
        finalCode: 'return 1;',
        status: 'submitted' as const,
        startedAt: '2026-11-25T08:00:00.000Z',
        finishedAt: '2026-11-25T09:00:00.000Z',
        updatedAt: '2026-11-25T09:00:00.000Z',
      })),
    );
    return { ...tables, attempts: [...tables.attempts, ...attempts] };
  };
}

/** The reminder under the title of a block: its line of «Entrega:» and who is missing. */
function reminder(page: Page, title: string): Locator {
  return block(page, title).locator('app-deadline-reminder');
}

// The reminder of a due date near in Bloques (step 7.4d, D-118): who is missing, by name
test.describe('recordatorio de una entrega cercana', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  async function open(page: Page, count = 0): Promise<void> {
    await page.clock.setFixedTime(REMINDER_NOW);
    await startAs(page, USERS.teacher, { seed: submittedTema5(count) });
    await page.goto(blocksUrl(GROUPS.basic));
    await expect(blockList(page)).toBeVisible();
  }

  test('una entrega en dos días recuerda quién falta, por su nombre', async ({ page }) => {
    await open(page, 3);
    await expect(reminder(page, TEMA_5)).toContainText(
      /Entrega:\s*vie 27 nov, 23:59\s*·\s*en 2 días/,
    );
    await expect(reminder(page, TEMA_5)).toContainText('3 de 24 lo han entregado todo');
    await expect(reminder(page, TEMA_5)).toContainText(/Faltan 21:\s*Adrián López Vidal/);
    // The ones who submitted are not named, and the line that did not need it is not drawn
    await expect(reminder(page, TEMA_5)).not.toContainText('Lucía Martín Gómez');
  });

  test('una entrega pasada hace cinco días sin nadie lo dice sin nombrar a nadie', async ({
    page,
  }) => {
    await open(page);
    await expect(reminder(page, TEMA_5)).toContainText('Nadie ha entregado todavía');
    await expect(reminder(page, RECOVERY)).toContainText(
      /Entrega:\s*vie 20 nov, 23:59\s*·\s*hace 5 días/,
    );
    await expect(reminder(page, RECOVERY)).toContainText('Nadie ha entregado todavía');
  });

  test('con todo el grupo entregado, dice «Todos lo han entregado»', async ({ page }) => {
    await open(page, DAW_STUDENT_IDS.length);
    await expect(reminder(page, TEMA_5)).toContainText('Todos lo han entregado');
    await expect(reminder(page, TEMA_5)).not.toContainText('Faltan');
  });

  test('una fecha de hace 19 días no se recuerda', async ({ page }) => {
    await open(page);
    await expect(block(page, TEMA_4)).toContainText('hace 19 días');
    await expect(reminder(page, TEMA_4)).toHaveCount(0);
  });

  test('al cambiar la fecha de un bloque, el recordatorio sale sin recargar', async ({ page }) => {
    await open(page);
    const title = 'Tema 1: Bucles y condicionales';
    await expect(reminder(page, title)).toHaveCount(0);

    const menu = await openMenu(page, `Acciones del bloque «${title}»`);
    await menu.getByRole('menuitem', { name: 'Fecha de entrega para todo el bloque' }).click();
    const dialog = page.getByRole('dialog', { name: 'Fecha de entrega' });
    await dialog.getByRole('textbox', { name: 'Día' }).fill('28/11/2026');
    await dialog.getByRole('button', { name: 'Guardar' }).click();

    await expect(reminder(page, title)).toContainText(/Entrega:\s*sáb 28 nov/);
    await expect(reminder(page, title)).toContainText('Todos lo han entregado');
  });
});
