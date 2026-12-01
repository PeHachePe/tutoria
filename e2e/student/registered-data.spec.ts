import { expect, test, type Page } from '@playwright/test';

import { SEED } from '../../src/app/data/mock/fixtures/seed';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { expectNoPageScroll, REFLOW_WIDTH, VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';

const HEADING = { level: 1, name: 'Datos registrados' } as const;
const NOTICE = { name: 'Antes de empezar: tus datos' } as const;

/** The workspace of an exercise Lucía has, as a link from outside would open it. */
function exerciseLink(): string {
  const groups = new Set(
    SEED.enrollments.filter(({ userId }) => userId === USERS.student).map(({ groupId }) => groupId),
  );
  const hiddenBlocks = new Set(
    SEED.classBlocks.filter((block) => block.isHidden).map(({ id }) => id),
  );
  const assignment = SEED.assignments.find(
    ({ groupId, blockId, isHidden }) =>
      groups.has(groupId) && !isHidden && !hiddenBlocks.has(blockId),
  )!;
  return `/alumno/ejercicio/${assignment.id}`;
}

async function expectNotice(page: Page): Promise<void> {
  await expect(page.getByRole('dialog', NOTICE)).toBeVisible();
}

// The registered data (ficha 05b, step 1.9) and the notice on them that a new student sees first
test.describe('datos registrados', () => {
  test('accesibilidad: pasa axe en cada ancho', A11Y, async ({ page }) => {
    test.slow();
    await startAs(page, USERS.student);
    await page.goto('/alumno/datos');
    await expect(page.getByRole('heading', HEADING)).toBeVisible();
    for (const { name, width, height } of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await expectNoAxeViolations(page, name);
    }
  });

  test('accesibilidad: pasa axe con el aviso abierto', A11Y, async ({ page }) => {
    await startAs(page, USERS.student, { dataNoticeSeen: false });
    await page.goto('/alumno');
    await expectNotice(page);

    await expectNoAxeViolations(page, 'aviso');
  });

  test('un alumno nuevo ve el aviso en el catálogo, y tras «Entendido» no vuelve', async ({
    page,
  }) => {
    await startAs(page, USERS.student, { dataNoticeSeen: false });
    await page.goto('/alumno');
    await expectNotice(page);

    await page.getByRole('button', { name: 'Entendido' }).click();
    await expect(page.getByRole('dialog', NOTICE)).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
    await expect(page.getByRole('dialog', NOTICE)).toHaveCount(0);
  });

  test('el aviso sale también entrando por un enlace a un ejercicio', async ({ page }) => {
    await startAs(page, USERS.student, { dataNoticeSeen: false });

    await page.goto(exerciseLink());

    await expectNotice(page);
  });

  test('el aviso no tapa la pantalla de los datos, que cuenta como vista', async ({ page }) => {
    await startAs(page, USERS.student, { dataNoticeSeen: false });
    await page.goto('/alumno/datos');
    await expect(page.getByRole('heading', HEADING)).toBeVisible();
    await expect(page.getByRole('dialog', NOTICE)).toHaveCount(0);

    await page.getByRole('link', { name: 'Ir a los ejercicios' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeFocused();
    await expect(page.getByRole('dialog', NOTICE)).toHaveCount(0);
  });

  test('«Ver los detalles» del aviso lleva a los datos', async ({ page }) => {
    await startAs(page, USERS.student, { dataNoticeSeen: false });
    await page.goto('/alumno');

    await page.getByRole('dialog', NOTICE).getByRole('link', { name: 'Ver los detalles' }).click();

    await expect(page).toHaveURL('/alumno/datos');
    await expect(page.getByRole('dialog', NOTICE)).toHaveCount(0);
    await expect(page.getByRole('heading', HEADING)).toBeVisible();
  });

  test('lleva a los ajustes y a los ejercicios', async ({ page }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno/datos');

    await page.getByRole('link', { name: 'Ir a los ajustes' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeFocused();
    await page.getByRole('link', { name: 'Ver los datos registrados' }).click();
    await expect(page.getByRole('heading', HEADING)).toBeFocused();
    await page.getByRole('link', { name: 'Ir a los ejercicios' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeFocused();
  });

  test(`no se desplaza de lado a ${REFLOW_WIDTH} px`, async ({ page }) => {
    await startAs(page, USERS.student);
    await page.setViewportSize({ width: REFLOW_WIDTH, height: 640 });
    await page.goto('/alumno/datos');
    await expect(page.getByRole('heading', HEADING)).toBeVisible();

    await expectNoPageScroll(page, `${REFLOW_WIDTH} px`, { vertical: false });
  });
});
