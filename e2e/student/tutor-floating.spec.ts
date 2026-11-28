import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { failNextRequest, setLatency } from '../support/dev-toolbar';
import { VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';
import {
  askAboutExample,
  askTutor,
  bubble,
  conversation,
  questionField,
  tutorToggle,
} from '../support/tutor';
import { ASSIGNMENTS, openExercise, runCode, SUM_CODE } from '../support/workspace';

const PHONE = VIEWPORTS[0];
const TABLET = { width: 900, height: 800 } as const;
const QUESTION = '¿Qué tiene que devolver la función?';

/** The open floating tutor, by its heading. */
function floatingTutor(page: Page) {
  return page.locator('#floating-tutor');
}

/** «Ampliar el código»: expanded, the tutor folds into the mascot. */
function expandCode(page: Page) {
  return page.getByRole('button', { name: 'Ampliar el código' }).click();
}

/** The code expanded and a failed run: the shortcut of each example, with the tutor folded. */
async function failWithTutorFolded(page: Page): Promise<void> {
  await startAs(page, USERS.student);
  await openExercise(page, ASSIGNMENTS.notStarted);
  await expandCode(page);
  await expect(tutorToggle(page)).toHaveAttribute('aria-expanded', 'false');
  await runCode(page, SUM_CODE.partial);
}

// The floating tutor (ficha 03, step 1.7, D-033) and its bubble (ficha 04, steps 6.2c and 6.2d)
test.describe('tutor flotante', () => {
  test(
    'accesibilidad: pasa axe con el tutor flotante abierto y con el bocadillo',
    A11Y,
    async ({ page }) => {
      await failWithTutorFolded(page);
      await tutorToggle(page).click();
      await expect(floatingTutor(page)).toBeVisible();
      await expectNoAxeViolations(page, 'flotante abierto');
      await page.getByRole('button', { name: 'Minimizar el tutor' }).click();

      // Slow, so the bubble thinks while axe looks at it, with the shortcuts disabled
      await setLatency(page, 'Lenta');
      await askAboutExample(page).click();
      await expect(page.getByText('El tutor está pensando…')).toBeAttached();
      await expect(askAboutExample(page)).toHaveAttribute('aria-disabled', 'true');
      await expectNoAxeViolations(page, 'bocadillo pensando, atajo deshabilitado');
      await expect(bubble(page)).toBeVisible({ timeout: 10_000 });
      await expectNoAxeViolations(page, 'bocadillo con respuesta');
      await setLatency(page, 'Sin espera');

      await failNextRequest(page, 'Sin conexión');
      await askAboutExample(page, 2).click();
      await expect(bubble(page)).toHaveAccessibleName(/No he podido responder/);
      await expectNoAxeViolations(page, 'bocadillo con error');
    },
  );

  test('«Hacer flotante» y «Fijar» se recuerdan al recargar', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await page.getByRole('button', { name: 'Hacer flotante el tutor' }).click();
    await expect(tutorToggle(page)).toBeVisible();
    await expect(page.getByRole('separator', { name: 'Ancho del código' })).toHaveCount(0);

    await page.reload();
    await expect(tutorToggle(page)).toHaveAttribute('aria-expanded', 'false');
    await tutorToggle(page).click();
    await floatingTutor(page).getByRole('button', { name: 'Fijar el tutor a la derecha' }).click();
    await expect(tutorToggle(page)).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('separator', { name: 'Ancho del código' })).toBeVisible();
    await expect(tutorToggle(page)).toHaveCount(0);
  });

  test('flota siempre con el código ampliado y a 900 px, donde no se puede fijar', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await expandCode(page);
    await expect(tutorToggle(page)).toBeVisible();
    await page.getByRole('button', { name: 'Ampliar el código' }).click();
    await expect(tutorToggle(page)).toHaveCount(0);

    await page.setViewportSize(TABLET);
    await expect(tutorToggle(page)).toBeVisible();
    await tutorToggle(page).click();
    await expect(floatingTutor(page)).toBeVisible();
    await expect(
      page.getByRole('button', { name: /^(Hacer flotante|Fijar) el tutor/ }),
    ).toHaveCount(0);
  });

  test('la mascota abre el tutor con el foco en la pregunta; «Minimizar» y Esc lo pliegan con el foco en la mascota', async ({
    page,
  }) => {
    await page.setViewportSize(TABLET);
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);

    await tutorToggle(page).click();
    await expect(tutorToggle(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(questionField(page)).toBeFocused();
    await page.getByRole('button', { name: 'Minimizar el tutor' }).click();
    await expect(floatingTutor(page)).toHaveCount(0);
    await expect(tutorToggle(page)).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(questionField(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(floatingTutor(page)).toHaveCount(0);
    await expect(tutorToggle(page)).toBeFocused();
    await expect(tutorToggle(page)).toHaveAttribute('aria-expanded', 'false');
  });

  test('una respuesta con el tutor plegado aparece en el bocadillo, que lo abre', async ({
    page,
  }) => {
    await page.setViewportSize(TABLET);
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await tutorToggle(page).click();
    await askTutor(page, QUESTION);
    await page.getByRole('button', { name: 'Minimizar el tutor' }).click();
    await expect(bubble(page)).toHaveCount(0);

    // Folded while the tutor writes: the answer comes out in the bubble
    await setLatency(page, 'Lenta');
    await tutorToggle(page).click();
    await questionField(page).fill('¿Y si el vector está vacío?');
    await questionField(page).press('Enter');
    await page.getByRole('button', { name: 'Minimizar el tutor' }).click();
    await expect(bubble(page)).toBeVisible({ timeout: 10_000 });
    await bubble(page).click();
    await expect(floatingTutor(page)).toBeVisible();
    await expect(conversation(page).getByText('¿Y si el vector está vacío?')).toBeVisible();
    await expect(bubble(page)).toHaveCount(0);
  });
});

// «Pregúntale al tutor» from the results, with the tutor folded (ficha 04, step 6.2d)
test.describe('«Pregúntale al tutor» y el bocadillo', () => {
  test('el atajo enseña «pensando» y la respuesta sin mover el foco; «Cerrar el aviso» deja el punto y da el foco a la mascota', async ({
    page,
  }) => {
    await failWithTutorFolded(page);
    await setLatency(page, 'Lenta');
    const shortcut = askAboutExample(page);
    await shortcut.click();
    await expect(page.getByText('El tutor está pensando…')).toBeAttached();
    await expect(shortcut).toBeFocused();
    await expect(bubble(page)).toBeVisible({ timeout: 10_000 });
    await expect(shortcut).toBeFocused();

    await page.getByRole('button', { name: 'Cerrar el aviso' }).click();
    await expect(bubble(page)).toHaveCount(0);
    await expect(tutorToggle(page)).toBeFocused();
    // The dot of the unseen answer stays on the mascot, and its name says so
    await expect(tutorToggle(page)).toHaveAccessibleName('Abrir el tutor, respuesta nueva');
    await tutorToggle(page).click();
    await expect(tutorToggle(page)).toHaveAccessibleName('Cerrar el tutor');
    await expect(conversation(page).getByText('sum([1, 2, 3])', { exact: true })).toBeVisible();
  });

  test('si la petición falla, el aviso abre el tutor con «Reintentar»', async ({ page }) => {
    await failWithTutorFolded(page);
    await failNextRequest(page, 'Sin conexión');
    await askAboutExample(page).click();
    await expect(bubble(page)).toHaveAccessibleName(/No he podido responder/);
    await bubble(page).click();
    const alert = conversation(page).getByRole('alert');
    await expect(alert).toContainText('El tutor no ha podido responder.');
    await alert.getByRole('button', { name: 'Reintentar' }).click();
    await expect(alert).toHaveCount(0);
  });

  test('en el móvil, el atajo abre la pestaña «Tutor»', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await page.getByRole('tab', { name: 'Código' }).click();
    await runCode(page, SUM_CODE.partial);
    await askAboutExample(page).click();
    await expect(page.getByRole('tab', { name: 'Tutor', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(conversation(page).getByText('sum([1, 2, 3])', { exact: true })).toBeVisible();
  });
});
