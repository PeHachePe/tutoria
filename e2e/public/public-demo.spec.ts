import { expect, test, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { startAs, USERS } from '../support/session';

/** The ribbon over every page: a note for screen readers, a band of «DEMO» for the eyes. */
function ribbon(page: Page) {
  return page.getByRole('note').filter({ hasText: 'Versión de demostración' });
}

/** Every request the page makes outside its own server: none in the public demo. */
function watchOtherOrigins(page: Page): string[] {
  const others: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.hostname !== 'localhost' && url.protocol !== 'data:' && url.protocol !== 'blob:') {
      others.push(request.url());
    }
  });
  return others;
}

/** A solution of «Año bisiesto», to see that the published demo can run it. */
const SOLUTION =
  'function isLeapYear(year) {\n  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;\n}\n';

// The public demo (7.4h3, D-129) as a visitor finds it: the `demo-public` build, with
// `npm run e2e:public`. The rest of the app is the same as `demo`, which the e2e project covers
test.describe('la demo pública', () => {
  test('el acceso avisa de qué es una demo, con la cinta y sin la etiqueta a sí misma', async ({
    page,
  }) => {
    const others = watchOtherOrigins(page);
    await startAs(page, null);
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1, name: 'Acceso' })).toBeVisible();

    await expect(page.getByText('Estás en la demo de TutorIA')).toBeVisible();
    await expect(page.getByText(/el tutor no usa inteligencia artificial/)).toBeVisible();
    await expect(ribbon(page)).toContainText(
      'datos de ejemplo y un tutor sin inteligencia artificial',
    );
    await expect(ribbon(page).getByText('DEMO', { exact: true })).toBeVisible();
    // The tag to the public demo is for the real site: here it would lead to itself
    await expect(page.getByRole('link', { name: /Probar la demo/ })).toHaveCount(0);

    // In with a demo account, as the notice says
    await page.getByRole('button', { name: 'Cuentas de demostración' }).click();
    await page.getByRole('menuitem', { name: /^Docente(?! sin clases)/ }).click();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/docente/en-vivo');
    expect(others).toEqual([]);
  });

  test('dentro, la barra lleva la insignia «DEMO» junto al nombre y la cinta sigue', async ({
    page,
  }) => {
    const others = watchOtherOrigins(page);
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();

    const brand = page.getByRole('banner').getByRole('link', { name: 'TutorIA' });
    // The badge is for the eyes: the ribbon tells screen readers, and the link stays «TutorIA»
    await expect(brand.getByText('DEMO', { exact: true })).toBeVisible();
    await expect(brand).toHaveAccessibleName('TutorIA');
    await expect(ribbon(page)).toBeAttached();
    await expect(ribbon(page).getByText('DEMO', { exact: true })).toBeVisible();
    expect(others).toEqual([]);
  });

  test('las pruebas de un ejercicio se ejecutan con la política de seguridad de la web publicada', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    await page
      .getByRole('link', { name: /^Empezar.*Año bisiesto/s })
      .first()
      .click();

    const editor = page.getByRole('textbox', { name: 'Código' });
    await editor.click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.insertText(SOLUTION);
    await page.getByRole('button', { name: 'Ejecutar pruebas' }).click();
    // The worker evaluates the code under the policy of `vercel.json`, which this server applies
    await expect(page.getByText(/Todas superadas/).first()).toBeVisible();
  });

  test(
    'accesibilidad: el acceso de la demo pública, con su aviso y la cinta',
    A11Y,
    async ({ page }) => {
      await startAs(page, null);
      await page.goto('/login');
      await expect(page.getByText('Estás en la demo de TutorIA')).toBeVisible();
      await expectNoAxeViolations(page, 'acceso de la demo pública');
    },
  );

  test('accesibilidad: el catálogo de la demo pública, con la insignia', A11Y, async ({ page }) => {
    await startAs(page, USERS.student);
    await page.goto('/alumno');
    await expect(page.getByRole('heading', { level: 1, name: 'Ejercicios' })).toBeVisible();
    await expectNoAxeViolations(page, 'catálogo de la demo pública');
  });
});
