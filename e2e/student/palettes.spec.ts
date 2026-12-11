import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { startAs, USERS } from '../support/session';
import { BLOCKS, expectLiveLoaded, GROUPS, liveUrl } from '../support/teacher';
import { askTutor, tutorToggle } from '../support/tutor';
import { ASSIGNMENTS, openExercise } from '../support/workspace';

/** The colour palettes (7.3) by the name the menus give them and the `data-palette` they apply. */
const PALETTES = [
  { name: 'Verde', applied: null },
  { name: 'Azul', applied: 'blue' },
  { name: 'Violeta', applied: 'violet' },
  { name: 'Teja', applied: 'terracotta' },
] as const;

/** The two non-brand ones, to change from one to another. */
const [GREEN, BLUE, VIOLET] = PALETTES;

/** The palette the page has applied: the brand one is no attribute at all (theme.scss). */
async function expectApplied(page: Page, applied: string | null): Promise<void> {
  const html = page.locator('html');
  if (applied) await expect(html).toHaveAttribute('data-palette', applied);
  else await expect(html).not.toHaveAttribute('data-palette');
}

/** Chooses a colour in the theme menu of the bar, which every profile has. */
async function chooseInBar(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Cambiar el tema' }).click();
  await page.getByRole('menuitemradio', { name, exact: true }).click();
  // The menu closes with the choice, so nothing covers the page
  await expect(page.getByRole('menu')).toHaveCount(0);
}

// The colour palettes (step 7.3, D-114) with the simulated data
test.describe('paletas de color', () => {
  for (const { name, applied } of PALETTES) {
    test(
      `accesibilidad: el alumno con la paleta ${name.toLowerCase()} pasa axe en claro y en oscuro`,
      A11Y,
      async ({ page }) => {
        test.slow();
        await startAs(page, USERS.student);
        await page.goto('/alumno');
        await expect(
          page.getByRole('heading', { name: 'Continúa donde lo dejaste' }),
        ).toBeVisible();
        await chooseInBar(page, name);
        await expectApplied(page, applied);
        await expectNoAxeViolations(page, `catálogo, ${name}`);

        await page.goto('/alumno/ajustes');
        await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
        await expect(page.getByRole('radio', { name, exact: true })).toBeChecked();
        await expectNoAxeViolations(page, `ajustes, ${name}`);

        await openExercise(page, ASSIGNMENTS.notStarted);
        await expectApplied(page, applied);
        await expectNoAxeViolations(page, `pantalla de trabajo, ${name}`);
      },
    );

    test(
      `accesibilidad: el panel en vivo del docente con la paleta ${name.toLowerCase()} pasa axe en claro y en oscuro`,
      A11Y,
      async ({ page }) => {
        test.slow();
        await startAs(page, USERS.teacher);
        await page.goto(liveUrl(GROUPS.web, BLOCKS.validation));
        await expectLiveLoaded(page);
        await chooseInBar(page, name);
        await expectApplied(page, applied);
        await expectNoAxeViolations(page, `panel en vivo, ${name}`);
      },
    );
  }

  test('en Ajustes › Apariencia › Color se elige, lo marca la barra y sigue tras recargar', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno/ajustes');
    await expect(page.getByRole('radio', { name: GREEN.name, exact: true })).toBeChecked();
    await expectApplied(page, GREEN.applied);

    await page.getByRole('radio', { name: BLUE.name, exact: true }).click();

    await expectApplied(page, BLUE.applied);
    await page.getByRole('button', { name: 'Cambiar el tema' }).click();
    await expect(page.getByRole('menuitemradio', { name: BLUE.name, exact: true })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(
      page.getByRole('menuitemradio', { name: GREEN.name, exact: true }),
    ).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('Escape');

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
    await expectApplied(page, BLUE.applied);
    await expect(page.getByRole('radio', { name: BLUE.name, exact: true })).toBeChecked();
  });

  test('en la barra se elige, lo marcan los Ajustes y sigue tras recargar', async ({ page }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno/ajustes');
    await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();

    await chooseInBar(page, VIOLET.name);

    await expectApplied(page, VIOLET.applied);
    await expect(page.getByRole('radio', { name: VIOLET.name, exact: true })).toBeChecked();
    await page.reload();
    await expectApplied(page, VIOLET.applied);
    await expect(page.getByRole('radio', { name: VIOLET.name, exact: true })).toBeChecked();
  });

  test('el docente también elige el color en la barra y lo conserva al recargar', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await page.goto(liveUrl(GROUPS.web, BLOCKS.validation));
    await expectLiveLoaded(page);

    await chooseInBar(page, BLUE.name);
    await expectApplied(page, BLUE.applied);
    await page.reload();

    await expectLiveLoaded(page);
    await expectApplied(page, BLUE.applied);
  });

  test('se le pide al tutor desde la mascota del catálogo, y «Deshacer» devuelve el color', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    await expect(page.getByRole('heading', { name: 'Continúa donde lo dejaste' })).toBeVisible();
    await tutorToggle(page).click();

    await askTutor(page, 'Cambia el color a azul');

    await expectApplied(page, BLUE.applied);
    await expect(page.getByText('Color azul')).toBeVisible();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expectApplied(page, GREEN.applied);
    await expect(page.getByText('Ajustes como estaban')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
  });

  test('se le pide al tutor del ejercicio, y el color sigue tras recargar', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);

    await askTutor(page, 'Cambia el color a violeta');

    await expectApplied(page, VIOLET.applied);
    await page.reload();
    await expectApplied(page, VIOLET.applied);
  });
});
