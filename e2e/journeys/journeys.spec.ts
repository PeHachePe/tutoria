import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { DAW_RESIT_BLOCK } from '../../src/app/data/mock/fixtures/exercises';
import { fixtureId } from '../../src/app/data/mock/fixtures/fixture-id';
import { chooseOwnPassword, openUsers, signInAs, signOut } from '../support/admin';
import { waitForGlobe } from '../support/guide';
import { openSecondTab, startAs, USERS } from '../support/session';
import { expectLiveLoaded, GROUPS, liveUrl } from '../support/teacher';
import { askForHint, askTutor, conversation } from '../support/tutor';
import {
  ASSIGNMENTS,
  exercisePath,
  results,
  runCode,
  solveAndSubmit,
  SUM_CODE,
  SUM_TITLE,
} from '../support/workspace';

/** «Recuperación del tema 2» of 1.º DAW A, where Lucía has not started «Suma…» yet. */
const RESIT_BLOCK = fixtureId('block', DAW_RESIT_BLOCK);
const LUCIA = 'Lucía Martín Gómez';
const WIDE = { width: 1440, height: 900 } as const;

/** Her card of «Suma…» in that block: the one she can start, the other is submitted. */
function resitCard(page: Page) {
  return page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { level: 3, name: SUM_TITLE, exact: true }) })
    .filter({ has: page.getByRole('link', { name: /Empezar/ }) });
}

// A whole journey of each profile with the simulated data (7.4g): what each one comes to do, from
// the first page to the last, through the menus and links a person would use
test.describe('recorridos completos por perfil', () => {
  test('la alumna abre un ejercicio, falla, pide pista, pregunta, lo resuelve y lo entrega', async ({
    page,
  }) => {
    test.slow();
    await startAs(page, USERS.student);
    await page.goto(APP_PATHS.student.catalog);
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
    await resitCard(page)
      .getByRole('link', { name: /Empezar/ })
      .click();
    await expect
      .poll(() => new URL(page.url()).pathname)
      .toBe(exercisePath(ASSIGNMENTS.notStarted));
    await expect(page.getByRole('heading', { level: 1, name: SUM_TITLE })).toBeVisible();

    await runCode(page, SUM_CODE.partial);
    await expect(results(page)).not.toContainText('Todas superadas');
    await askForHint(page);
    await askTutor(page, '¿Por qué me sale NaN?');
    await expect(conversation(page).locator('time')).toHaveCount(3);

    await solveAndSubmit(page);
    await page.getByRole('link', { name: 'Ejercicios', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
    await expect(resitCard(page)).toHaveCount(0);
  });

  test('la docente sigue en En vivo a la alumna que trabaja y abre su detalle', async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize(WIDE);
    await startAs(page, USERS.teacher);
    await page.goto(liveUrl(GROUPS.basic, RESIT_BLOCK));
    await expectLiveLoaded(page);
    // 24 students, eight a page: the search keeps her on the first
    await page.getByRole('searchbox', { name: 'Buscar alumno' }).fill('Lucía');
    const row = page.getByRole('row').filter({ hasText: LUCIA });
    await expect(row).toContainText('Sin empezar');

    // Lucía, in another tab with her own session, works while Marta looks
    const student = await openSecondTab(page, USERS.student);
    await student.goto(exercisePath(ASSIGNMENTS.notStarted));
    await expect(student.getByRole('heading', { level: 1, name: SUM_TITLE })).toBeVisible();
    await runCode(student, SUM_CODE.partial);
    await expect(row).toContainText('Con fallos');
    await askForHint(student);
    await expect(row).toContainText('1 (nivel 1)');

    await row.getByRole('link', { name: LUCIA, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: LUCIA })).toBeVisible();
    const timeline = page.getByRole('region', { name: 'Línea temporal' });
    await expect(timeline).toContainText('Pidió una pista · nivel 1');
    await expect(timeline).toContainText('Ejecutó las pruebas');

    // She submits, and the detail says so without reloading
    await solveAndSubmit(student);
    await expect(timeline).toContainText('Entregó el ejercicio');
    await expect(page.getByRole('region', { name: 'Código entregado' })).toBeVisible();
  });

  test('la administración da de alta a una alumna y la matricula, y ella entra a su catálogo', async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize({ width: 1280, height: 900 });
    await startAs(page, USERS.admin);
    await page.goto(APP_PATHS.root);
    await page.getByRole('link', { name: 'Usuarios' }).click();
    await openUsers(page);

    await page.getByRole('button', { name: 'Alta de varios…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Alta de varios alumnos' });
    await dialog
      .getByRole('textbox', { name: 'Nombre y correo, uno por línea' })
      .fill('Nora Gil Serrano;nora.gil@tutoria.test');
    await dialog.getByRole('button', { name: 'Comprobar la lista' }).click();
    await dialog.getByRole('combobox', { name: 'Matricular en una clase' }).click();
    await page.getByRole('option', { name: /^1\.º DAW A · \d{4}\/\d{2}$/ }).click();
    await dialog.getByRole('button', { name: 'Crear 1 cuenta' }).click();
    await expect(dialog.getByRole('status')).toContainText('1 cuenta creada y matriculada');
    const password =
      (await dialog.getByRole('listitem').locator('code').first().textContent()) ?? '';
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await page
      .getByRole('dialog', { name: '¿Cerrar sin guardar las contraseñas?' })
      .getByRole('button', { name: 'Cerrar sin guardarlas' })
      .click();

    await signOut(page);
    await signInAs(page, 'nora.gil@tutoria.test', password);
    await chooseOwnPassword(page, password);
    await page
      .getByRole('dialog', { name: 'Antes de empezar: tus datos' })
      .getByRole('button', { name: 'Entendido' })
      .click();
    // Her own welcome, though the administration used the tab before (GuideStore, 7.4g5b)
    expect((await waitForGlobe(page)).title).toBe('¡Hola, Nora!');
    await page.getByRole('button', { name: 'Saltar la bienvenida' }).click();
    // Enrolled in 1.º DAW A: its exercises are hers
    await expect(page.getByRole('heading', { level: 3, name: SUM_TITLE }).first()).toBeVisible();
  });
});
