import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { startAs, USERS } from '../support/session';
import {
  ATTEMPTS,
  attemptUrl,
  BLOCKS,
  expectLiveLoaded,
  GROUPS,
  historyUrl,
  liveUrl,
} from '../support/teacher';

/** The student whose record the tests open: Lucía, in both groups of 1.º DAW A. */
const STUDENT = 'Lucía Martín Gómez';

const BASIC = '1.º DAW A · Programación básica';
const WEB = '1.º DAW A · Desarrollo web en entorno cliente';

/** The record of a student (ficha 16) in a group, as its link builds the URL. */
function recordUrl(student: string, group: string): string {
  return `/docente/alumnos/${student}?grupo=${group}`;
}

/** The group of the URL of the page, which the record keeps in `?grupo=`. */
function groupOf(page: Page): string | null {
  return new URL(page.url()).searchParams.get('grupo');
}

/** Waits for the record of a student: their name as the title. */
async function expectRecord(page: Page, name: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Progreso' })).toBeVisible();
}

// The record of a student (steps 7.4j and 7.4g4) with the simulated data
test.describe('ficha del alumno', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await startAs(page, USERS.teacher);
  });

  test('se llega desde el nombre en el detalle del intento, con el grupo del intento', async ({
    page,
  }) => {
    await page.goto(attemptUrl(ATTEMPTS.solved));
    await page
      .getByRole('heading', { level: 1 })
      .getByRole('link', { name: 'Hugo Sánchez Ferrer' })
      .click();

    await expectRecord(page, 'Hugo Sánchez Ferrer');
    await expect.poll(() => groupOf(page)).toBe(GROUPS.basic);
    await expect(page.getByRole('combobox', { name: 'Grupo' })).toHaveText(BASIC);
  });

  test('se llega desde el icono «Ficha de …» de En vivo, en el grupo que se ve', async ({
    page,
  }) => {
    await page.goto(liveUrl(GROUPS.web, BLOCKS.validation));
    await expectLiveLoaded(page);
    await page.getByRole('link', { name: 'Ficha de Aya Benali Haddad' }).click();

    await expectRecord(page, 'Aya Benali Haddad');
    await expect.poll(() => groupOf(page)).toBe(GROUPS.web);
    await expect(page.getByRole('combobox', { name: 'Grupo' })).toHaveText(WEB);

    // Back to the session it was opened from, not to the history
    await page.getByRole('link', { name: 'Volver a la sesión' }).click();
    await expectLiveLoaded(page);
    await expect(page).toHaveURL(liveUrl(GROUPS.web, BLOCKS.validation));
  });

  test('se llega desde el alumnado del histórico y desde «Se atascaron en alguna prueba:»', async ({
    page,
  }) => {
    await page.goto(historyUrl(GROUPS.basic));
    const students = page.getByRole('heading', { name: 'El alumnado, bloque a bloque' });
    await expect(students).toBeVisible();
    await page.getByRole('link', { name: 'Aya Benali Haddad' }).first().click();
    await expectRecord(page, 'Aya Benali Haddad');
    await expect.poll(() => groupOf(page)).toBe(GROUPS.basic);

    await page.goBack();
    await expect(students).toBeVisible();
    await page
      .getByRole('cell', { name: /^Se atascaron en alguna prueba:/ })
      .first()
      .getByRole('link', { name: 'Carmen Navarro Gil' })
      .click();
    await expectRecord(page, 'Carmen Navarro Gil');
    await expect.poll(() => groupOf(page)).toBe(GROUPS.basic);
  });

  test('cuenta el progreso, la evolución, lo que destaca y cada bloque', async ({ page }) => {
    await page.goto(recordUrl(USERS.student, GROUPS.basic));
    await expectRecord(page, STUDENT);

    await expect(page.getByRole('region', { name: 'Progreso' })).toContainText(
      '8 de 17 ejercicios superados',
    );
    await expect(page.getByRole('region', { name: 'Evolución' })).toContainText(
      'Pide las mismas pistas que al principio',
    );
    await expect(page.getByRole('region', { name: 'Lo que destaca' })).toContainText(
      'Repitió para practicar 1 ejercicio ya entregado:',
    );
    const blocks = page.getByRole('table', {
      name: 'Ejercicios de cada bloque y lo que hizo en cada uno',
    });
    await expect(
      blocks.getByRole('rowheader', { name: 'Tema 1: Bucles y condicionales' }),
    ).toBeVisible();
    await expect(
      blocks.getByRole('rowheader', { name: 'Tema 4: Cadenas y formato' }),
    ).toBeVisible();
  });

  test('el selector de grupo cambia la ficha, guarda el grupo en la URL y sigue al recargar', async ({
    page,
  }) => {
    await page.goto(recordUrl(USERS.student, GROUPS.basic));
    await expectRecord(page, STUDENT);

    await page.getByRole('combobox', { name: 'Grupo' }).click();
    await page.getByRole('option', { name: WEB }).click();
    await expect.poll(() => groupOf(page)).toBe(GROUPS.web);
    await expect(page.getByRole('combobox', { name: 'Grupo' })).toHaveText(WEB);
    await expect(page.getByRole('region', { name: 'Progreso' })).toContainText(
      '1 de 15 ejercicios superados',
    );

    await page.reload();
    await expectRecord(page, STUDENT);
    await expect(page.getByRole('combobox', { name: 'Grupo' })).toHaveText(WEB);
  });

  test('abre un intento desde la ficha y «Volver a la ficha» devuelve al mismo grupo', async ({
    page,
  }) => {
    await page.goto(recordUrl(USERS.student, GROUPS.web));
    await expectRecord(page, STUDENT);

    await page.getByRole('link', { name: 'Validar un correo electrónico' }).click();
    await expect(
      page.getByRole('heading', { level: 1 }).getByRole('link', { name: STUDENT }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Volver a la ficha' }).click();
    await expectRecord(page, STUDENT);
    await expect.poll(() => groupOf(page)).toBe(GROUPS.web);
    await expect(page.getByRole('combobox', { name: 'Grupo' })).toHaveText(WEB);
  });

  test('la ficha de un alumno de otro docente no se encuentra', async ({ page }) => {
    await page.goto(`/docente/alumnos/${USERS.studentOtherClass}`);
    await expect(page.getByText('No encontramos a este alumno')).toBeVisible();
    await expect(page.getByText('Puede que no esté en ninguno de tus grupos')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Volver al histórico' })).toBeVisible();
  });

  test(
    'accesibilidad: pasa axe con la ficha y con el alumno que no se encuentra',
    A11Y,
    async ({ page }) => {
      test.slow();
      await page.goto(recordUrl(USERS.student, GROUPS.basic));
      await expectRecord(page, STUDENT);
      await expectNoAxeViolations(page, 'ficha del alumno');

      await page.goto(`/docente/alumnos/${USERS.studentOtherClass}`);
      await expect(page.getByText('No encontramos a este alumno')).toBeVisible();
      await expectNoAxeViolations(page, 'alumno que no se encuentra');
    },
  );
});
