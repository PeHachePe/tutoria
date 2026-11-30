import { expect, type Locator, type Page } from '@playwright/test';

import { act, GLOBE, type GlobeTexts, nextGlobe, readGlobe, STEP_ATTRIBUTE } from '../manual/tour';

/**
 * The guided help (ficha 13) as the user meets it: the help button of the bar, its panel and the
 * globes of a tour. The manual (e2e/manual) does every task from beginning to end; these helpers
 * let the e2e stop on a globe to look at it (step 7.1c2).
 */

/** The help button of the bar: «Ayuda», or «Ayuda: 2 de 4 primeros pasos hechos». */
export function helpButton(page: Page): Locator {
  return page.getByRole('banner').getByRole('button', { name: /^Ayuda/ });
}

export function helpPanel(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Ayuda' });
}

export async function openHelp(page: Page): Promise<Locator> {
  await helpButton(page).click();
  const panel = helpPanel(page);
  await expect(panel).toBeVisible();
  return panel;
}

/** The globe of the tour on screen (driver.js), a dialog with its title. */
export function globe(page: Page): Locator {
  return page.locator(GLOBE);
}

/** «Paso 2 de 5» of the globe on screen. */
export function globeProgress(page: Page): Locator {
  return globe(page).locator('.driver-popover-progress-text');
}

/** A button of the footer of the globe on screen, by its text («Siguiente», «Entendido»…). */
export function globeButton(page: Page, name: string | RegExp): Locator {
  return globe(page).getByRole('button', { name });
}

/** A globe read on screen, with what tells it from the one before (as `nextGlobe` sees it). */
export type ShownGlobe = GlobeTexts & { readonly key: string };

/** Waits for the next globe, other than `last`, and reads it. A tour that ends before fails. */
export async function waitForGlobe(
  page: Page,
  last: ShownGlobe | null = null,
): Promise<ShownGlobe> {
  const key = await nextGlobe(page, last?.key ?? null);
  if (key === null) throw new Error('La tarea ha terminado antes de lo esperado.');
  return { ...(await readGlobe(globe(page))), key };
}

/**
 * Follows the tour on screen as the user would (`act` of the manual, or `how`) until the globe
 * with `title`; returns every globe seen, that one the last.
 */
export async function followUntil(
  page: Page,
  title: string,
  how: (page: Page) => Promise<void> = (page) => act(page, globe(page)),
): Promise<ShownGlobe[]> {
  const seen: ShownGlobe[] = [];
  let last: ShownGlobe | null = null;
  for (;;) {
    const shown = await waitForGlobe(page, last);
    seen.push(shown);
    if (shown.title === title) return seen;
    last = shown;
    await how(page);
  }
}

/** Waits for the tour to end: driver.js takes its class off the body. */
export async function expectTourEnded(page: Page): Promise<void> {
  await expect(page.locator('body')).not.toHaveClass(/driver-active/);
  await expect(globe(page)).toHaveCount(0);
}

/** The tabulator never needs as many presses to reach the piece of a step from its globe. */
const MAX_TABS = 20;

/**
 * Does what the globe on screen asks with the keyboard alone: Enter on «Siguiente», which has the
 * focus, or Tab until the piece of a step with an action and Enter on it (ficha 13: the tabulator
 * goes through the globe and the lit piece).
 */
export async function actWithKeyboard(page: Page): Promise<void> {
  const next = globe(page).locator('.driver-popover-next-btn');
  if (await next.isVisible()) {
    await expect(next).toBeFocused();
    await page.keyboard.press('Enter');
    return;
  }
  const anchor = (await globe(page).getAttribute(STEP_ATTRIBUTE)) ?? '';
  for (let presses = 0; presses < MAX_TABS; presses++) {
    await page.keyboard.press('Tab');
    const onPiece = await page.evaluate(
      (anchor) =>
        document.activeElement?.closest('[data-guide]')?.getAttribute('data-guide') === anchor,
      anchor,
    );
    if (onPiece) {
      await page.keyboard.press('Enter');
      return;
    }
  }
  throw new Error(`El tabulador no llega a la pieza «${anchor}».`);
}

/**
 * The beacons of «Ayuda de esta pantalla», at the end of the page: buttons «Ayuda: …» out of the
 * bar, whose help button may have a name alike («Ayuda: 2 de 4 primeros pasos hechos»).
 */
export function beacons(page: Page): Locator {
  return page
    .getByRole('button', { name: /^Ayuda: / })
    .and(page.locator('[aria-haspopup="dialog"]'))
    .filter({
      has: page.locator('xpath=self::*[not(ancestor::*[@role="banner"])]'),
    });
}

type Box = { x: number; y: number; width: number; height: number } | null;

/** Whether two boxes on screen overlap: a globe beside its piece never covers it. */
export function overlap(a: Box, b: Box): boolean {
  if (!a || !b) throw new Error('Falta una de las dos cajas.');
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/**
 * Follows the tour on screen as the user would until its last globe, the one with «Terminar», and
 * returns every globe seen, that one the last.
 */
export async function followToLast(page: Page): Promise<ShownGlobe[]> {
  const seen: ShownGlobe[] = [];
  let last: ShownGlobe | null = null;
  for (;;) {
    const shown = await waitForGlobe(page, last);
    seen.push(shown);
    if (await globeButton(page, 'Terminar').isVisible()) return seen;
    last = shown;
    await act(page, globe(page));
  }
}

/** The lit hole of the dark layer of a beacon's globe, as driver.js draws it (an SVG path). */
export async function beaconCutout(page: Page): Promise<Box> {
  const d = await page.locator('.driver-hint-overlay path').getAttribute('d');
  // The second subpath: M (left + radius),top h (width − 2·radius) a… v (height − 2·radius) …
  const match = /M[\d.]+,[\d.]+[^M]*M([\d.]+),([\d.]+) h([\d.]+) a([\d.]+).*? v([\d.]+)/.exec(
    d ?? '',
  );
  if (!match) return null;
  const [left, top, width, radius, height] = match.slice(1).map(Number);
  return { x: left - radius, y: top, width: width + 2 * radius, height: height + 2 * radius };
}
