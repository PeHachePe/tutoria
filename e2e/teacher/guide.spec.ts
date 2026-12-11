import { expect, type Page, test } from '@playwright/test';

import { followTour } from '../manual/tour';
import { startFromPanel } from '../manual/panel';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { CLASSES, groupsUrl } from '../support/groups';
import {
  beacons,
  expectTourEnded,
  followToLast,
  followUntil,
  globe,
  globeButton,
  globeProgress,
  helpButton,
  openHelp,
  overlap,
  waitForGlobe,
} from '../support/guide';
import { VIEWPORTS } from '../support/layout';
import { type SeedVariant, startAs, USERS } from '../support/session';
import {
  ATTEMPTS,
  attemptUrl,
  blocksUrl,
  exerciseUrl,
  EXERCISES,
  historyUrl,
} from '../support/teacher';

/** Nuria, a teacher without classes: every first step to do and the empty screens. */
const NEWCOMER = USERS.teacherWithoutGroups;
const CREATE_CLASS = 'Crear tu clase y matricular a su alumnado';
const PHONE = VIEWPORTS[0];

/**
 * Nuria with an exercise of her own in the bank, so «Añadir un ejercicio al banco» is done, and in
 * every subject, so the class she creates in the test can take it.
 */
const withOwnExercise: SeedVariant = (tables) => {
  const own = tables.exercises.find(({ archivedAt }) => !archivedAt)!;
  return {
    ...tables,
    exercises: tables.exercises.map((exercise) =>
      exercise === own ? { ...exercise, createdBy: NEWCOMER } : exercise,
    ),
    exerciseSubjects: [
      ...tables.exerciseSubjects.filter(({ exerciseId }) => exerciseId !== own.id),
      ...tables.subjects.map(({ id }) => ({ exerciseId: own.id, subjectId: id })),
    ],
  };
};

function sideMenu(page: Page) {
  return page.getByRole('navigation', { name: 'Principal' });
}

// The guided help of the teacher (ficha 13, step 7.0b1)
test.describe('ayuda guiada del docente', () => {
  test('la bienvenida, en doce pasos, acaba en «Crear tu clase…», que se hace entera', async ({
    page,
  }) => {
    test.slow();
    await startAs(page, NEWCOMER, { welcomeSeen: false });
    await page.goto('/docente');

    expect((await waitForGlobe(page)).title).toBe('¡Hola, Nuria!');
    await expect(globeProgress(page)).toHaveText('Paso 1 de 12');
    const seen = await followUntil(page, 'Por dónde seguir');
    expect(seen).toHaveLength(12);
    await globeButton(page, `Siguiente: ${CREATE_CLASS}`).click();

    // The class, its subjects and its students (e2e/manual/actions.ts fills the dialogs in)
    await followToLast(page);
    await globeButton(page, 'Terminar').click();
    await expectTourEnded(page);
    await expect(page.getByRole('table')).toBeVisible();

    const panel = await openHelp(page);
    // The name as Chrome gives it: the hidden «, hecha» is out of the flow (sr-only), with a space
    await expect(
      panel.getByRole('region', { name: 'Primeros pasos' }).getByRole('button', {
        name: `${CREATE_CLASS} , hecha`,
      }),
    ).toBeVisible();
  });

  test('«Crear tu clase» de En vivo, Bloques e Histórico empieza su tarea', async ({ page }) => {
    await startAs(page, NEWCOMER);
    for (const path of ['/docente/en-vivo', blocksUrl(), historyUrl()]) {
      await page.goto(path);
      await page.getByRole('main').getByRole('button', { name: 'Crear tu clase' }).click();
      expect((await waitForGlobe(page)).title, path).toBe('Grupos');
      await globeButton(page, 'Cerrar').click();
      await expectTourEnded(page);
    }
  });

  test('a 375 px, la tarea abre el menú lateral, lo vuelve a abrir tras Esc y lo cierra al elegir', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await startAs(page, NEWCOMER);
    await page.goto('/docente/en-vivo');
    await page.getByRole('main').getByRole('button', { name: 'Crear tu clase' }).click();

    expect((await waitForGlobe(page)).title).toBe('Grupos');
    const groups = sideMenu(page).getByRole('link', { name: 'Grupos' });
    await expect(groups).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(groups).toBeInViewport();
    await expect(globe(page)).toBeVisible();

    await groups.click();
    await expect(page).toHaveURL(/grupos/);
    expect((await waitForGlobe(page)).title).toBe('Añadir clase');
    await expect(groups).not.toBeInViewport();
  });

  for (const viewport of [VIEWPORTS[2], PHONE]) {
    test(`en un diálogo alto, a ${viewport.name}, el globo se ve y deja libres sus botones`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await startAs(page, NEWCOMER);
      await page.goto('/docente/en-vivo');
      await page.getByRole('main').getByRole('button', { name: 'Crear tu clase' }).click();

      await followUntil(page, 'Tus asignaturas');
      await expect(globe(page)).toBeInViewport();
      const dialog = page.getByRole('dialog', { name: /^Añadir asignaturas a/ });
      const globeBox = await globe(page).boundingBox();
      for (const button of await dialog.getByRole('button').all()) {
        if (await button.isVisible()) {
          expect(overlap(await button.boundingBox(), globeBox), await button.innerText()).toBe(
            false,
          );
        }
      }
    });
  }

  test(
    'accesibilidad: «Recorrer esta pantalla» y «Ayuda de esta pantalla» en las siete pantallas',
    A11Y,
    async ({ page }) => {
      test.slow();
      await startAs(page, USERS.teacher);
      for (const path of [
        '/docente/en-vivo',
        attemptUrl(ATTEMPTS.solved),
        '/docente/ejercicios',
        exerciseUrl(EXERCISES.started),
        blocksUrl(),
        '/docente/grupos',
        historyUrl(),
      ]) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

        await (
          await openHelp(page)
        )
          .getByRole('button', { name: /Recorrer esta pantalla/ })
          .click();
        await waitForGlobe(page);
        await expectNoAxeViolations(page, `recorrido de ${path}`);
        await globeButton(page, 'Cerrar').click();
        await expectTourEnded(page);

        await (
          await openHelp(page)
        )
          .getByRole('button', { name: /^Ayuda de esta pantalla/ })
          .click();
        await expect(beacons(page).first()).toBeFocused();
        await expectNoAxeViolations(page, `balizas de ${path}`);
        await page.keyboard.press('Escape');
        await expect(beacons(page)).toHaveCount(0);
        await expect(helpButton(page)).toBeVisible();
      }
    },
  );

  test('«Editar» de la clase explica por qué no está en el menú de quien no la creó (7.4c)', async ({
    page,
  }) => {
    // Javier gives a subject in Marta's class: he can duplicate it but not rename it
    await startAs(page, USERS.otherTeacher);
    await page.goto(groupsUrl(CLASSES.daw));
    await startFromPanel(page, 'edit-class');

    const steps = await followTour(page);
    expect(steps.at(-1)?.title).toBe('«Editar» no está en tu menú');
    expect(steps.at(-1)?.text).toContain('Solo cambia el nombre o el curso quien creó la clase');
    await expectTourEnded(page);
  });

  test('«Duplicar…» explica por qué no está en el menú de quien no da ninguna asignatura (7.4c)', async ({
    page,
  }) => {
    // Javier created 1.º DAM B, but here Marta gives both its subjects: he can rename it, not
    // duplicate it, because the new class would take no subject of his
    const othersSubjects: SeedVariant = (tables) => ({
      ...tables,
      groups: tables.groups.map((group) =>
        group.classId === CLASSES.dam ? { ...group, teacherId: USERS.teacher } : group,
      ),
    });
    await startAs(page, USERS.otherTeacher, { seed: othersSubjects });
    await page.goto(groupsUrl(CLASSES.dam));
    await startFromPanel(page, 'duplicate-class');

    const steps = await followTour(page);
    expect(steps.at(-1)?.title).toBe('«Duplicar…» no está en tu menú');
    expect(steps.at(-1)?.text).toContain('La duplica quien da en ella alguna asignatura');
    await expectTourEnded(page);
  });

  test('asignar el primer ejercicio ofrece «Siguiente: Seguir la clase en vivo» (7.0b2)', async ({
    page,
  }) => {
    test.slow();
    await startAs(page, NEWCOMER, { seed: withOwnExercise });
    await page.goto('/docente/en-vivo');
    await page.getByRole('main').getByRole('button', { name: 'Crear tu clase' }).click();

    // Each one decides the next once its last globe shows, with the data read again
    for (const next of ['Crear un bloque', 'Asignar un ejercicio a un bloque']) {
      await followToLast(page);
      await globeButton(page, `Siguiente: ${next}`).click();
    }
    await followToLast(page);
    await expect(globeButton(page, 'Siguiente: Seguir la clase en vivo')).toBeVisible();
  });
});
