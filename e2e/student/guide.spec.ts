import { expect, type Locator, test } from '@playwright/test';

import { FRESH_STUDENT_ID } from '../../src/app/data/mock/fixtures/users';
import { STUDENT_ANCHORS } from '../../src/app/core/guide/anchors/student-anchors';
import { preparationFor } from '../manual/actions';
import { startFromPanel } from '../manual/panel';
import { followTour } from '../manual/tour';
import {
  actWithKeyboard,
  beacons,
  expectTourEnded,
  globe,
  followUntil,
  globeButton,
  globeProgress,
  helpButton,
  openHelp,
  overlap,
  waitForGlobe,
} from '../support/guide';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';
import { fakeSpeech } from '../support/speech';
import { SEED } from '../../src/app/data/mock/fixtures/seed';

/** Tomás, new in 1.º DAM B: nothing started, so every first step is still to do. */
const NEWCOMER = FRESH_STUDENT_ID;
const CATALOG = { level: 1, name: 'Ejercicios' } as const;

function firstSteps(panel: Locator): Locator {
  return panel.getByRole('region', { name: 'Primeros pasos' });
}

function howTo(panel: Locator): Locator {
  return panel.getByRole('region', { name: '¿Cómo se hace…?' });
}

/** The workspace of the first exercise a student has, as a link from outside would open it. */
function exerciseOf(userId: string): string {
  const groups = new Set(
    SEED.enrollments.filter((enrollment) => enrollment.userId === userId).map((e) => e.groupId),
  );
  const hiddenBlocks = new Set(SEED.classBlocks.filter((b) => b.isHidden).map(({ id }) => id));
  const assignment = SEED.assignments.find(
    ({ groupId, blockId, isHidden }) =>
      groups.has(groupId) && !isHidden && !hiddenBlocks.has(blockId),
  )!;
  return `/alumno/ejercicio/${assignment.id}`;
}

// The guided help of the student (ficha 13, step 7.0a)
test.describe('ayuda guiada del alumno', () => {
  test('la bienvenida sale tras el aviso de datos, en siete pasos, y no vuelve', async ({
    page,
  }) => {
    await startAs(page, NEWCOMER, { dataNoticeSeen: false, welcomeSeen: false });
    await page.goto('/alumno');
    await page.getByRole('button', { name: 'Entendido' }).click();

    const first = await waitForGlobe(page);
    expect(first.title).toBe('¡Hola, Tomás!');
    await expect(globeProgress(page)).toHaveText('Paso 1 de 7');
    const seen = await followUntil(page, 'Por dónde seguir');
    expect(seen.map(({ title }) => title)).toEqual([
      '¡Hola, Tomás!',
      'La ayuda',
      'Claro u oscuro',
      'Tu idioma',
      'Tu menú',
      'Tus asignaturas',
      'Por dónde seguir',
    ]);
    await globeButton(page, 'Terminar').click();
    await expectTourEnded(page);

    // Its data read (the button counts the first steps), the welcome would have started by now
    await page.reload();
    await expect(helpButton(page)).toHaveAccessibleName('Ayuda: 0 de 4 primeros pasos hechos');
    await expect(page.locator('body')).not.toHaveClass(/driver-active/);
  });

  test('entrando por un enlace a un ejercicio, la bienvenida espera al catálogo', async ({
    page,
  }) => {
    await startAs(page, NEWCOMER, { welcomeSeen: false });
    await page.goto(exerciseOf(NEWCOMER));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(helpButton(page)).toHaveAccessibleName(/primeros pasos hechos/);
    await expect(page.locator('body')).not.toHaveClass(/driver-active/);

    await page.getByRole('link', { name: 'Ejercicios', exact: true }).click();
    await expect(page.getByRole('heading', CATALOG)).toBeVisible();
    expect((await waitForGlobe(page)).title).toBe('¡Hola, Tomás!');
  });

  test('cambiar el idioma a mitad la vuelve a enseñar en el nuevo', async ({ page }) => {
    await startAs(page, NEWCOMER, { welcomeSeen: false });
    await page.goto('/alumno');
    await followUntil(page, 'Tu idioma');

    // The step lets the user use the button it explains
    await page.getByRole('button', { name: 'Cambiar el idioma' }).click();
    await page.getByRole('menuitemradio', { name: 'English' }).click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect((await waitForGlobe(page)).title).toBe('Hello, Tomás!');
    await expect(globeProgress(page)).toHaveText('Step 1 of 7');
  });

  for (const mode of [
    { name: 'con el teclado', width: 1280, height: 800, keyboard: true },
    { name: 'a 375 px, con las pestañas', width: 375, height: 667, keyboard: false },
  ]) {
    test(`los primeros pasos, encadenados de principio a fin, ${mode.name}`, async ({ page }) => {
      test.slow();
      await page.setViewportSize(mode);
      await startAs(page, NEWCOMER);
      await page.goto('/alumno');
      const how = mode.keyboard ? actWithKeyboard : undefined;
      const choose = async (button: Locator) => {
        if (mode.keyboard) {
          await button.focus();
          await page.keyboard.press('Enter');
        } else {
          await button.click();
        }
      };

      const panel = await openHelp(page);
      await expect(panel.getByText('0 de 4')).toBeVisible();
      await choose(firstSteps(panel).getByRole('button', { name: 'Empezar un ejercicio' }));

      // Each one ends offering the next, which starts where the user is
      for (const [lastTitle, next] of [
        ['Aquí escribes', 'Ejecutar las pruebas'],
        ['Los resultados', 'Pedir una pista al tutor'],
        ['Pregúntale', 'Entregar'],
      ]) {
        await followUntil(page, lastTitle, how);
        await choose(globeButton(page, `Siguiente: ${next}`));
      }
      // Its tests fail: «Entregar» is not possible yet, and the globe says so and ends
      await followUntil(page, 'Aún no puedes entregar', how);
      await choose(globeButton(page, 'Entendido'));
      await expectTourEnded(page);
      await expect(helpButton(page)).toHaveAccessibleName('Ayuda: 3 de 4 primeros pasos hechos');

      await preparationFor(STUDENT_ANCHORS.submit)!(page);
      await choose(firstSteps(await openHelp(page)).getByRole('button', { name: 'Entregar' }));
      const confirm = (await followUntil(page, 'Confírmalo', how)).at(-1)!;
      // Esc closes the dialog, not the task: back to the step that opened it
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: '¿Entregar el ejercicio?' })).toHaveCount(0);
      expect((await waitForGlobe(page, confirm)).title).toBe('Entregar');
      await followUntil(page, '¡Entregado!', how);
      await choose(globeButton(page, 'Terminar'));
      await expectTourEnded(page);

      // The last one done, the mascot celebrates it until «Entendido»
      const done = await openHelp(page);
      await expect(done.getByRole('heading', { name: '¡Ya sabes lo básico!' })).toBeVisible();
      await done.getByRole('button', { name: 'Entendido' }).click();
      await expect(firstSteps(done)).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(helpButton(page)).toHaveAccessibleName('Ayuda');
    });
  }

  test('el panel: el progreso, «Ya sé usarla», el filtro sin tildes y las tareas que aún no se pueden', async ({
    page,
  }) => {
    await startAs(page, NEWCOMER);
    await page.goto('/alumno');
    const panel = await openHelp(page);

    await expect(panel.getByRole('progressbar', { name: 'Primeros pasos hechos' })).toBeVisible();
    await expect(firstSteps(panel).getByRole('listitem')).toHaveCount(4);
    // Not hidden: disabled, with its reason as its description, and a click does nothing
    const practise = howTo(panel).getByRole('button', {
      name: 'Practicar de nuevo un ejercicio entregado',
    });
    await expect(practise).toHaveAttribute('aria-disabled', 'true');
    await expect(practise).toHaveAccessibleDescription(
      'No disponible: Cuando hayas entregado un ejercicio',
    );
    await practise.press('Enter');
    await expect(panel).toBeVisible();

    // While the first steps show, the list does not repeat them; the filter finds them
    await expect(howTo(panel).getByRole('button', { name: 'Entregar' })).toHaveCount(0);
    const filter = panel.getByRole('searchbox', { name: 'Busca una tarea' });
    await filter.fill('que datos');
    await expect(howTo(panel).getByRole('button')).toHaveText([/Ver qué datos se registran/]);
    await filter.fill('entregar');
    await expect(howTo(panel).getByRole('button', { name: 'Entregar' })).toBeVisible();
    await filter.fill('xyz');
    await expect(howTo(panel).getByText('Ninguna tarea coincide con «xyz».')).toBeVisible();
    await filter.fill('');

    await panel.getByRole('button', { name: 'Ya sé usarla' }).click();
    await expect(firstSteps(panel)).toHaveCount(0);
    await expect(howTo(panel).getByRole('button', { name: 'Entregar' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(helpButton(page)).toHaveAccessibleName('Ayuda');

    await page.reload();
    await expect(firstSteps(await openHelp(page))).toHaveCount(0);
  });

  test('las tareas de un menú lo resaltan entero, con el globo a su lado sin taparlo', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    for (const [task, title] of [
      ['previous-attempt', 'Elige uno'],
      ['registered-data', 'Datos registrados'],
    ]) {
      await startFromPanel(page, task);
      await followUntil(page, title);
      const menu = page.getByRole('menu');
      await expect(menu).toBeVisible();
      expect(overlap(await menu.boundingBox(), await globe(page).boundingBox())).toBe(false);
      // Esc closes the menu, and the task goes back to the step that opened it
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
      await expect(globe(page)).toBeVisible();
      await globeButton(page, 'Cerrar').click();
      await expectTourEnded(page);
    }
  });

  test('«Recorrer esta pantalla» en las cuatro pantallas; en Ajustes, «Activar la voz» sigue por sus opciones', async ({
    page,
  }) => {
    test.slow();
    await fakeSpeech(page);
    await startAs(page, USERS.student);
    for (const path of ['/alumno', exerciseOf(USERS.student), '/alumno/datos', '/alumno/ajustes']) {
      await page.goto(path);
      const panel = await openHelp(page);
      await panel.getByRole('button', { name: /Recorrer esta pantalla/ }).click();
      const steps = await followTour(page);
      expect(steps.length, path).toBeGreaterThan(3);
      await expectTourEnded(page);
      if (path === '/alumno/ajustes') {
        expect(steps.map(({ title }) => title)).toContain('La voz del tutor');
        await expect(page.getByRole('switch', { name: /voz/ }).first()).toBeChecked();
      }
    }
  });

  test('las balizas: «Ayuda: …», el foco en la primera, y se apagan con Esc, «Ocultar la ayuda» o al cambiar de pantalla', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    const showBeacons = async () => {
      await (await openHelp(page)).getByRole('button', { name: /^Ayuda de esta pantalla/ }).click();
      await expect(beacons(page).first()).toBeFocused();
    };

    await showBeacons();
    await expect(beacons(page).first()).toHaveAttribute('aria-haspopup', 'dialog');
    expect(await beacons(page).count()).toBeGreaterThan(5);
    // Its globe lights its piece; Esc closes it and gives the focus back to the beacon
    const first = beacons(page).first();
    await first.click();
    await expect(globe(page)).toBeVisible();
    await expect(page.locator('.driver-hint-overlay')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(globe(page)).toHaveCount(0);
    await expect(first).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(beacons(page)).toHaveCount(0);

    await showBeacons();
    await beacons(page).nth(1).click();
    await globeButton(page, 'Ocultar la ayuda').click();
    await expect(beacons(page)).toHaveCount(0);

    await showBeacons();
    await page
      .getByRole('link', { name: /Empezar|Continuar/ })
      .first()
      .click();
    await expect(page).toHaveURL(/ejercicio/);
    await expect(beacons(page)).toHaveCount(0);
  });

  test(
    'accesibilidad: pasa axe con el panel y sus atajos, un globo, el globo del diálogo de entrega y las balizas',
    A11Y,
    async ({ page }) => {
      test.slow();
      await startAs(page, NEWCOMER);
      await page.goto(exerciseOf(NEWCOMER));
      await preparationFor(STUDENT_ANCHORS.submit)!(page);

      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        const panel = await openHelp(page);
        await expectNoAxeViolations(page, `panel a ${name}`);
        // The shortcuts (7.1d) are a view of the panel (7.4h1), opened with the keyboard: the dialog
        // takes the name of its title, and the focus goes there
        await panel.getByRole('button', { name: 'Atajos de teclado' }).press('Enter');
        const shortcuts = page.getByRole('dialog', { name: 'Atajos de teclado' });
        await expect(shortcuts.getByRole('heading', { level: 2 })).toBeFocused();
        await expect(
          shortcuts.getByRole('heading', { name: 'En el editor de código' }),
        ).toBeInViewport();
        await expectNoAxeViolations(page, `panel con los atajos a ${name}`);
        // Its arrow goes back to the help, with the focus on the button that opened the shortcuts
        await shortcuts.getByRole('button', { name: 'Volver a la ayuda' }).press('Enter');
        await expect(panel).toBeVisible();
        await expect(panel.getByRole('button', { name: 'Atajos de teclado' })).toBeFocused();
        // Not with Escape: its tooltip is open with the focus by keyboard, and the first Escape is
        // for the tooltip (WCAG 1.4.13)
        await panel.getByRole('button', { name: 'Cerrar la ayuda' }).click();
        await expect(panel).toBeHidden();

        await startFromPanel(page, 'submit');
        await followUntil(page, 'Entregar');
        await expectNoAxeViolations(page, `globo a ${name}`);
        await followUntil(page, 'Confírmalo');
        await expectNoAxeViolations(page, `globo en el diálogo de entrega a ${name}`);
        await page.keyboard.press('Escape');
        await globeButton(page, 'Cerrar').click();
        await expectTourEnded(page);

        await (
          await openHelp(page)
        )
          .getByRole('button', { name: /^Ayuda de esta pantalla/ })
          .click();
        await expect(beacons(page).first()).toBeFocused();
        await expectNoAxeViolations(page, `balizas a ${name}`);
        await beacons(page).first().click();
        await expect(globe(page)).toBeVisible();
        await expectNoAxeViolations(page, `globo de una baliza a ${name}`);
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await expect(beacons(page)).toHaveCount(0);
      }
    },
  );

  test('la mascota de los globos lleva los accesorios que el alumno eligió (7.0b2)', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno/ajustes');
    const bowTie = page.getByRole('switch', { name: 'Pajarita de cuadros' });
    const globeBowTie = globe(page).locator('.app-guide-mascot [data-testid="mascot-bow-tie"]');

    for (const wears of [true, false]) {
      if ((await bowTie.isChecked()) !== wears) await bowTie.click();
      await (await openHelp(page)).getByRole('button', { name: /Recorrer esta pantalla/ }).click();
      await waitForGlobe(page);
      await expect(globeBowTie).toHaveCount(wears ? 1 : 0);
      await globeButton(page, 'Cerrar').click();
      await expectTourEnded(page);
    }
  });
});
