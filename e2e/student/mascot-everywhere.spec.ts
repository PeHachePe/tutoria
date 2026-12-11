import { expect, test, type Locator, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { MOCK_PASSWORD } from '../../src/app/data/mock/fixtures/users';
import { signInAs, signOut } from '../support/admin';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';
import { askTutor, bubble, conversation, questionField, tutorToggle } from '../support/tutor';
import { ASSIGNMENTS, openExercise } from '../support/workspace';

const PHONE = VIEWPORTS[0];
const TABLET = { width: 900, height: 800 } as const;
const STUDENT_EMAIL = 'lucia.martin@tutoria.test';
const WELCOME = '¿Te ayudo a elegir ejercicio?';
const LEFT_TO_DO = '¿Qué me queda por hacer?';
/** A question of its own, which no suggested one of the empty conversation repeats. */
const ASKED = '¿Cuántos ejercicios me quedan?';

/** The pages of the student's area where the general conversation of the mascot lives. */
const PAGES = [
  { name: 'el catálogo', path: APP_PATHS.student.catalog, heading: 'Ejercicios' },
  { name: 'Ajustes', path: APP_PATHS.student.settings, heading: 'Ajustes' },
  { name: '«Datos registrados»', path: APP_PATHS.student.data, heading: 'Datos registrados' },
] as const;

/** The panel of the tutor, the region the mascot opens. */
function panel(page: Page): Locator {
  return page.getByRole('region', { name: 'Tutor', exact: true });
}

/** Opens the catalog and waits for it. */
async function openCatalog(page: Page): Promise<void> {
  await page.goto(APP_PATHS.student.catalog);
  await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
}

/** The bottom padding of the page: the room at its end for the mascot (D-138), if it is there. */
function roomAtTheEnd(page: Page): Locator {
  return page.getByRole('main');
}

/** The first exercise of the catalog the student has not started, as a link. */
async function enterAnExercise(page: Page): Promise<void> {
  await page
    .getByRole('link', { name: /^Empezar\b/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/alumno\/ejercicio\//);
}

// The mascot in all the student's area, with its general conversation (ficha 15, steps 7.4k1, 7.4k2
// and 7.4k3, D-137 to D-146), with the simulated data
test.describe('la mascota por toda el área del alumno', () => {
  test.beforeEach(async ({ page }) => startAs(page, USERS.student));

  for (const { name, path, heading } of PAGES) {
    test(`sale en ${name}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();

      await expect(tutorToggle(page)).toHaveAccessibleName('Abrir el tutor');
    });
  }

  test('en el ejercicio no sale «Abrir el tutor»: allí está el tutor de su intento, fijo a la derecha', async ({
    page,
  }) => {
    await openExercise(page, ASSIGNMENTS.notStarted);

    await expect(tutorToggle(page)).toHaveCount(0);
    await expect(panel(page)).toHaveAccessibleDescription('Sobre este ejercicio');
  });

  test('la bienvenida sale una vez: «Cerrar el aviso» no la vuelve a enseñar tras recargar', async ({
    page,
  }) => {
    await openCatalog(page);
    await expect(bubble(page)).toHaveAccessibleName(`Abrir el tutor: ${WELCOME}`);

    await page.getByRole('button', { name: 'Cerrar el aviso' }).click();
    await expect(bubble(page)).toHaveCount(0);
    await expect(tutorToggle(page)).toBeFocused();

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
    await expect(tutorToggle(page)).toBeVisible();
    await expect(bubble(page)).toHaveCount(0);
  });

  test('abrir la mascota también deja la bienvenida vista, y el aviso abre el panel', async ({
    page,
  }) => {
    await openCatalog(page);

    await bubble(page).click();
    await expect(panel(page)).toBeVisible();
    await page.getByRole('button', { name: 'Minimizar el tutor' }).click();
    await expect(bubble(page)).toHaveCount(0);

    await page.reload();
    await expect(tutorToggle(page)).toBeVisible();
    await expect(bubble(page)).toHaveCount(0);
  });

  test('se abre con el foco en la pregunta y se pliega con «Minimizar» o con Esc, devolviendo el foco a la mascota', async ({
    page,
  }) => {
    await openCatalog(page);

    await tutorToggle(page).click();
    await expect(tutorToggle(page)).toHaveAccessibleName('Cerrar el tutor');
    await expect(panel(page)).toHaveAccessibleDescription('Conversación general');
    await expect(questionField(page)).toBeFocused();

    await page.getByRole('button', { name: 'Minimizar el tutor' }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(tutorToggle(page)).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(questionField(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(tutorToggle(page)).toBeFocused();
    await expect(tutorToggle(page)).toHaveAttribute('aria-expanded', 'false');
  });

  test('«¿Qué me queda por hacer?» responde con el progreso del alumno', async ({ page }) => {
    await openCatalog(page);
    await tutorToggle(page).click();

    await page.getByRole('button', { name: LEFT_TO_DO }).click();

    await expect(conversation(page).getByText(/^Estás en Programación básica/)).toBeVisible();
    await expect(conversation(page)).toContainText('Has superado 9 de 32 ejercicios');
    await expect(conversation(page).getByText('Ha consultado tu progreso')).toBeVisible();
  });

  test('«Practicar bucles» propone un ejercicio y «Abrir el ejercicio» lleva a él', async ({
    page,
  }) => {
    await openCatalog(page);
    await tutorToggle(page).click();

    await page.getByRole('button', { name: 'Practicar bucles' }).click();
    await expect(conversation(page).getByText(/^He encontrado «/)).toBeVisible();
    await conversation(page).getByRole('button', { name: 'Abrir el ejercicio' }).click();

    await expect(page).toHaveURL(/\/alumno\/ejercicio\//);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Factorial de un número' }),
    ).toBeVisible();
    // Nothing to ask for on the page of the exercise itself, where its tutor is
    await expect(tutorToggle(page)).toHaveCount(0);
  });

  test('«Ponme uno de bucles» llega al mismo ejercicio, y un tema sin ejercicio lo dice sin fallar', async ({
    page,
  }) => {
    await openCatalog(page);
    await tutorToggle(page).click();

    await askTutor(page, 'Ponme uno de bucles');
    await expect(conversation(page).getByText(/^He encontrado «/)).toBeVisible();
    await expect(
      conversation(page).getByRole('button', { name: 'Abrir el ejercicio' }),
    ).toBeVisible();

    await askTutor(page, 'Practicar zzzz');
    await expect(
      conversation(page).getByText(/^No he encontrado ningún ejercicio así entre los tuyos/),
    ).toBeVisible();
    await expect(conversation(page).getByRole('alert')).toHaveCount(0);
  });

  test('la conversación sigue tras recargar', async ({ page }) => {
    await openCatalog(page);
    await tutorToggle(page).click();
    await askTutor(page, LEFT_TO_DO);

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
    await tutorToggle(page).click();

    await expect(conversation(page).getByText(LEFT_TO_DO, { exact: true })).toBeVisible();
    await expect(conversation(page)).toContainText('Has superado 9 de 32 ejercicios');
  });

  test('con «Mostrar la mascota fuera de los ejercicios» desactivado no hay mascota ni hueco al final, y se recuerda', async ({
    page,
  }) => {
    await openCatalog(page);
    await expect(tutorToggle(page)).toBeVisible();
    await expect(roomAtTheEnd(page)).toHaveCSS('padding-bottom', '96px');

    await page.goto(APP_PATHS.student.settings);
    await page.getByRole('switch', { name: 'Mostrar la mascota fuera de los ejercicios' }).click();
    await expect(tutorToggle(page)).toHaveCount(0);
    await expect(roomAtTheEnd(page)).toHaveCSS('padding-bottom', '24px');

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
    await expect(
      page.getByRole('switch', { name: 'Mostrar la mascota fuera de los ejercicios' }),
    ).not.toBeChecked();
    await expect(tutorToggle(page)).toHaveCount(0);
    await openCatalog(page);
    await expect(tutorToggle(page)).toHaveCount(0);
    await expect(roomAtTheEnd(page)).toHaveCSS('padding-bottom', '24px');
    // The one of an exercise is not that of the area: it goes on
    await openExercise(page, ASSIGNMENTS.notStarted);
    await expect(panel(page)).toHaveAccessibleDescription('Sobre este ejercicio');
  });

  test('en el móvil, abierta ocupa la pantalla con «Minimizar el tutor», y el catálogo deja hueco al final', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await openCatalog(page);
    await expect(roomAtTheEnd(page)).toHaveCSS('padding-bottom', '96px');

    await tutorToggle(page).click();
    const box = await panel(page).boundingBox();
    expect(box).toMatchObject({ x: 0, y: 0, width: PHONE.width, height: PHONE.height });
    await expect(tutorToggle(page)).toHaveCount(0);
    await expect(questionField(page)).toBeFocused();

    await page.getByRole('button', { name: 'Minimizar el tutor' }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(tutorToggle(page)).toBeVisible();
  });

  test(
    'accesibilidad: pasa axe plegada, con el aviso, abierta y con una conversación',
    A11Y,
    async ({ page }) => {
      test.slow();
      await openCatalog(page);
      await expect(bubble(page)).toBeVisible();
      await expectNoAxeViolations(page, 'mascota plegada con la bienvenida');

      await page.getByRole('button', { name: 'Cerrar el aviso' }).click();
      await expectNoAxeViolations(page, 'mascota plegada');

      await tutorToggle(page).click();
      await expect(panel(page)).toBeVisible();
      await expectNoAxeViolations(page, 'mascota abierta y vacía');

      await askTutor(page, LEFT_TO_DO);
      await expectNoAxeViolations(page, 'mascota abierta con una conversación');
    },
  );

  test.describe('privacidad de la conversación (7.4k2)', () => {
    /** The settings of the mascot's conversation. */
    function historySwitch(page: Page): Locator {
      return page.getByRole('switch', { name: 'Guardar la conversación en tu cuenta' });
    }

    /** Signs out and back in, as a new visit of the same student. */
    async function signOutAndIn(page: Page): Promise<void> {
      await signOut(page);
      await signInAs(page, STUDENT_EMAIL, MOCK_PASSWORD);
      await expect(page).toHaveURL(APP_PATHS.student.catalog);
    }

    test('guardada en la cuenta, la conversación sigue al cerrar la sesión y volver a entrar', async ({
      page,
    }) => {
      await openCatalog(page);
      await tutorToggle(page).click();
      await askTutor(page, ASKED);

      await signOutAndIn(page);
      await tutorToggle(page).click();

      await expect(conversation(page).getByText(ASKED, { exact: true })).toBeVisible();
    });

    test('sin guardarla en la cuenta, sigue tras recargar y no tras cerrar la sesión y volver a entrar', async ({
      page,
    }) => {
      await page.goto(APP_PATHS.student.settings);
      await historySwitch(page).click();
      await expect(historySwitch(page)).not.toBeChecked();
      await openCatalog(page);
      await tutorToggle(page).click();
      await askTutor(page, ASKED);

      await page.reload();
      await tutorToggle(page).click();
      await expect(conversation(page).getByText(ASKED, { exact: true })).toBeVisible();

      await signOutAndIn(page);
      await tutorToggle(page).click();
      await expect(conversation(page).getByText('¡Hola, Lucía!')).toBeVisible();
      await expect(conversation(page).getByText(ASKED, { exact: true })).toHaveCount(0);
      await expect(
        conversation(page).getByRole('list', { name: 'Preguntas sugeridas' }),
      ).toBeVisible();
    });

    test('«Borrar la conversación general» pregunta, «Cancelar» no borra y «Borrar todo» la deja vacía', async ({
      page,
    }) => {
      await openCatalog(page);
      await tutorToggle(page).click();
      await askTutor(page, ASKED);
      await page.getByRole('button', { name: 'Minimizar el tutor' }).click();
      await page.goto(APP_PATHS.student.settings);

      await page.getByRole('button', { name: 'Borrar la conversación general' }).click();
      const dialog = page.getByRole('dialog', {
        name: '¿Borrar toda la conversación general con la mascota?',
      });
      await expect(dialog).toContainText('No se puede deshacer.');
      await expect(dialog).toContainText(
        'Las conversaciones con el tutor de cada ejercicio no se borran.',
      );
      await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
      await dialog.getByRole('button', { name: 'Cancelar' }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByText('Conversación borrada.')).toHaveCount(0);
      await tutorToggle(page).click();
      await expect(conversation(page).getByText(ASKED, { exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Borrar la conversación general' }).click();
      await dialog.getByRole('button', { name: 'Borrar todo' }).click();

      await expect(page.getByText('Conversación borrada.')).toBeVisible();
      await expect(conversation(page).getByText(ASKED, { exact: true })).toHaveCount(0);
      await expect(conversation(page).getByText('¡Hola, Lucía!')).toBeVisible();
      await page.reload();
      await tutorToggle(page).click();
      await expect(conversation(page).getByText(ASKED, { exact: true })).toHaveCount(0);
    });

    test('«Datos registrados» nombra la conversación con la mascota y dónde borrarla', async ({
      page,
    }) => {
      await page.goto(APP_PATHS.student.data);

      const recorded = page.getByText('La conversación con la mascota fuera de los ejercicios');
      await expect(recorded).toBeVisible();
      await expect(page.getByText(/Solo la ves tú: tu docente no la ve\./)).toBeVisible();
      await expect(page.getByText(/En Ajustes › Mascota puedes borrarla entera/)).toBeVisible();
    });
  });

  test.describe('una sola mascota (7.4k3)', () => {
    test('con una tableta, abierta en el catálogo sigue abierta en el ejercicio, y vuelve con la pregunta escrita', async ({
      page,
    }) => {
      await page.setViewportSize(TABLET);
      await openCatalog(page);
      await tutorToggle(page).click();
      await expect(panel(page)).toHaveAccessibleDescription('Conversación general');
      const outside = await panel(page).boundingBox();
      await questionField(page).fill('¿Cómo se declara una variable?');

      await enterAnExercise(page);

      await expect(panel(page)).toBeVisible();
      await expect(tutorToggle(page)).toHaveAccessibleName('Cerrar el tutor');
      await expect(panel(page)).toHaveAccessibleDescription('Sobre este ejercicio');
      // The same corner and the same size, so it does not jump from one page to the other
      await expect
        .poll(async () => panel(page).boundingBox())
        .toEqual(expect.objectContaining({ x: outside!.x, y: outside!.y, width: outside!.width }));

      await page.getByRole('link', { name: 'Volver a los ejercicios' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
      await expect(panel(page)).toHaveAccessibleDescription('Conversación general');
      await expect(questionField(page)).toHaveValue('¿Cómo se declara una variable?');
    });

    test('plegada fuera, entra plegada en el ejercicio y vuelve plegada', async ({ page }) => {
      await page.setViewportSize(TABLET);
      await openCatalog(page);
      await expect(tutorToggle(page)).toHaveAttribute('aria-expanded', 'false');

      await enterAnExercise(page);
      await expect(tutorToggle(page)).toHaveAttribute('aria-expanded', 'false');
      await tutorToggle(page).click();
      await expect(panel(page)).toHaveAccessibleDescription('Sobre este ejercicio');
      await page.getByRole('button', { name: 'Minimizar el tutor' }).click();
      await expect(panel(page)).toHaveCount(0);

      await page.getByRole('link', { name: 'Volver a los ejercicios' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
      await expect(tutorToggle(page)).toHaveAttribute('aria-expanded', 'false');
      await expect(panel(page)).toHaveCount(0);
    });

    test('en el móvil, el ejercicio tiene la pestaña «Tutor» y la mascota vuelve plegada', async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await openCatalog(page);
      await tutorToggle(page).click();
      await expect(panel(page)).toBeVisible();
      await page.getByRole('button', { name: 'Minimizar el tutor' }).click();

      await enterAnExercise(page);
      await expect(page.getByRole('tab', { name: 'Tutor', exact: true })).toBeVisible();
      await expect(tutorToggle(page)).toHaveCount(0);

      await page.getByRole('link', { name: 'Volver a los ejercicios' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
      await expect(tutorToggle(page)).toHaveAttribute('aria-expanded', 'false');
    });
  });
});
