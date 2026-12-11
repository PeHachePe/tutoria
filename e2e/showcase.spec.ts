import { expect, test, type Page } from '@playwright/test';

import { LOADING_INDICATOR_DELAY_MS } from '../src/app/shared/skeleton/loading-skeleton';
import { A11Y, expectNoAxeViolations } from './support/axe';
import { startAs } from './support/session';
import { fakeSpeech } from './support/speech';

const HEADING = { level: 1, name: 'Muestrario de la interfaz' } as const;

async function openShowcase(page: Page): Promise<void> {
  await startAs(page, null);
  await page.goto('/dev/ui');
  await expect(page.getByRole('heading', HEADING)).toBeVisible();
}

/** The pieces of the reactions on screen: decorative, so only a data-testid finds the layer (4.8). */
function reactionPieces(page: Page) {
  return page.getByTestId('reaction-overlay').locator('.reaction-piece');
}

// The /dev/ui showcase (step 0.4): every visual piece of the app, so axe covers them all at once
test.describe('muestrario', () => {
  test.beforeEach(async ({ page }) => openShowcase(page));

  // The menus are checked by the shells test, and the snack bar lasts only 4 seconds
  test('accesibilidad: pasa axe con sus piezas y un diálogo', A11Y, async ({ page }) => {
    test.slow();
    await expectNoAxeViolations(page, 'inicial');

    await page.getByRole('button', { name: 'Entregar…' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectNoAxeViolations(page, 'diálogo');
  });

  // The menu of a call, where the browser cannot recognise speech: a call cannot start there, so the
  // showcase is where its options can be seen struck through with the reason (7.4n7b, D-163)
  test('sin reconocimiento de voz, el menú de la llamada tacha sus opciones con el motivo', async ({
    page,
  }) => {
    await fakeSpeech(page, { recognition: 'none' });
    await page.reload();
    await expect(page.getByRole('heading', HEADING)).toBeVisible();
    const card = page.getByRole('region', { name: 'Llamada con el tutor' });
    await card.getByRole('button', { name: 'Ajustes de la llamada' }).first().click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    for (const name of [
      'Interrumpir al tutor hablando',
      'Interrumpir al tutor con la tecla Control',
    ]) {
      const item = menu.getByRole('menuitemcheckbox', { name });
      await expect(item).toHaveAttribute('aria-disabled', 'true');
      await expect(item).toHaveAccessibleDescription(/Tu navegador no reconoce la voz/);
    }
    for (const ring of await menu
      .getByRole('menuitemradio', { name: /^(Trino|Campanitas|Gotas|Melodía)$/ })
      .all()) {
      await expect(ring).toHaveAttribute('aria-disabled', 'true');
    }
  });

  test('«Repetir la carga» enseña el esqueleto pasados 300 ms, y «Reintentar» cuenta', async ({
    page,
  }) => {
    const section = page.getByRole('region', { name: 'Carga, vacío y error' });
    const loading = section.getByRole('status').filter({ hasText: 'Cargando el ejemplo…' });

    const clicked = Date.now();
    await section.getByRole('button', { name: 'Repetir la carga' }).click();
    await expect(loading).toBeVisible();
    expect(Date.now() - clicked).toBeGreaterThanOrEqual(LOADING_INDICATOR_DELAY_MS);

    await section.getByRole('button', { name: 'Reintentar' }).click();
    await expect(section.getByRole('status').filter({ hasText: 'Reintentos:' })).toHaveText(
      'Reintentos: 1',
    );
  });

  test('la franja de 12 ejercicios del panel en vivo nombra a quien va lejos de la clase', async ({
    page,
  }) => {
    const live = page.getByRole('region', { name: 'Panel en vivo' });
    await expect(live).toContainText('Hugo sigue en el 2');
    await expect(live).toContainText('Lía va por el 12');
  });
});

// The reactions (1.8) play with motion here; with reduced motion, the rest of the e2e's setting
test.describe('muestrario: reacciones', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });
  test.beforeEach(async ({ page }) => openShowcase(page));

  test('accesibilidad: pasa axe con una reacción en marcha', A11Y, async ({ page }) => {
    await page.getByRole('button', { name: 'Fiesta' }).click();
    await expect.poll(() => reactionPieces(page).count()).toBeGreaterThan(1);

    await expectNoAxeViolations(page, 'reacción en marcha');
  });

  test('cada botón lanza su reacción con un emoji animado del propio servidor', async ({
    page,
  }) => {
    const section = page.getByRole('region', { name: 'Reacciones', exact: true });
    const images: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'image') images.push(request.url());
    });

    for (const button of await section.getByRole('button').all()) {
      await button.click();
      await expect.poll(() => reactionPieces(page).count()).toBeGreaterThan(0);
    }

    const origin = new URL(page.url()).origin;
    expect(images.filter((url) => !url.startsWith(origin) && !url.startsWith('data:'))).toEqual([]);
    expect(images.some((url) => /\/reactions\/[a-z0-9-]+\.webp$/.test(url))).toBe(true);
  });

  test('sin «Emojis animados», los emojis son los quietos', async ({ page }) => {
    const section = page.getByRole('region', { name: 'Reacciones', exact: true });
    await section.getByRole('switch', { name: 'Emojis animados' }).click();

    await section.getByRole('button', { name: 'Fiesta' }).click();

    const sources = page.getByTestId('reaction-overlay').locator('img[src*="reactions/"]');
    await expect.poll(() => sources.count()).toBeGreaterThan(0);
    for (const src of await sources.evaluateAll((all) =>
      all.map((img) => img.getAttribute('src')),
    )) {
      expect(src).toMatch(/reactions\/(still|mini)\//);
    }
  });

  test('reducidas, un solo icono; desactivadas, nada', async ({ page }) => {
    const section = page.getByRole('region', { name: 'Reacciones', exact: true });

    await section.getByRole('radio', { name: 'Reducidas' }).click();
    await section.getByRole('button', { name: 'Fiesta' }).click();
    await expect(reactionPieces(page)).toHaveCount(1);
    await expect(reactionPieces(page)).toHaveCount(0, { timeout: 10_000 });

    await section.getByRole('radio', { name: 'Desactivadas' }).click();
    await section.getByRole('button', { name: 'Fiesta' }).click();
    await expect(reactionPieces(page)).toHaveCount(0);
  });

  test('la capa no captura clics: se sigue usando la página mientras dura', async ({ page }) => {
    await page.getByRole('button', { name: 'Fiesta' }).click();
    await expect.poll(() => reactionPieces(page).count()).toBeGreaterThan(1);

    // Playwright refuses a click that another element would catch
    await page.getByRole('button', { name: 'Entregar…' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
});

test.describe('muestrario: reacciones con movimiento reducido', () => {
  test.beforeEach(async ({ page }) => openShowcase(page));

  test('un solo icono, que se desvanece sin moverse', async ({ page }) => {
    await page.getByRole('button', { name: 'Fiesta' }).click();

    await expect(reactionPieces(page)).toHaveCount(1);
    await expect(reactionPieces(page)).toHaveCount(0, { timeout: 10_000 });
  });
});
