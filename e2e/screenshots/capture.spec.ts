import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';

import { HIDE_DEV_ONLY_CSS } from '../support/dev-toolbar';
import { startAs, USERS } from '../support/session';
import { SCREENS, type Screen } from './screens';

/**
 * Takes the screenshots that `npm run screenshots` asks for (scripts/screenshots.mjs, 5.6): the
 * script passes the target and the output folder in SCREENSHOTS_TARGET.
 */
interface Target {
  /** Screens to capture: one for the evolution of a screen, all for a delivery. */
  readonly screens: readonly string[] | 'all';
  /** Folder for each screen, relative to docs/capturas; `{screen}` is replaced by its code. */
  readonly folder: string;
  /** A delivery also takes the desktop in dark mode. */
  readonly dark: boolean;
}

const VIEWPORTS = [
  { file: 'movil', width: 375, height: 812 },
  { file: 'tablet', width: 768, height: 1024 },
  { file: 'escritorio', width: 1280, height: 800 },
] as const;

const OUTPUT = join(process.cwd(), 'docs', 'capturas');

/** A zone still loading: its skeleton, or the zone itself while it says so. */
const LOADING = 'app-loading-skeleton, app-skeleton, [aria-busy="true"]';
/**
 * What a screen shows when it went wrong: an error is announced as an alert (LoadError, the errors
 * of a form or of the tutor) or in a snack bar.
 */
const ERRORS = '[role="alert"], mat-snack-bar-container';
const NOT_FOUND = { level: 1, name: 'Página no encontrada' } as const;

const target = readTarget();
const screens = selectScreens(target);

if (screens.length === 0) {
  test('no hay pantallas terminadas que capturar', () => {
    console.log('Ninguna pantalla registrada en e2e/screenshots/screens.ts.');
  });
}

for (const screen of screens) {
  test(`capturas de ${screen.code}`, async ({ page }) => {
    await startAs(page, screen.user && USERS[screen.user]);
    const folder = join(OUTPUT, target.folder.replace('{screen}', screen.code));

    for (const viewport of VIEWPORTS) {
      await capture(page, screen, viewport, 'light', join(folder, `${viewport.file}.png`));
    }
    if (target.dark) {
      const desktop = VIEWPORTS[2];
      await capture(page, screen, desktop, 'dark', join(folder, 'escritorio-oscuro.png'));
    }
  });
}

async function capture(
  page: Page,
  screen: Screen,
  viewport: (typeof VIEWPORTS)[number],
  colorScheme: 'light' | 'dark',
  path: string,
): Promise<void> {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
  await page.goto(screen.path);
  await expect(page.locator('main h1')).toBeVisible();
  await screen.prepare?.(page);
  await expectReady(page, `${screen.code} (${viewport.file}, ${colorScheme})`);
  await page.evaluate(() => document.fonts.ready);
  // The dev toolbar and the dev-only parts of a screen (the demo accounts of the login) are not part of the app
  await page.addStyleTag({ content: HIDE_DEV_ONLY_CSS });
  await page.screenshot({ path, fullPage: true, animations: 'disabled' });
}

/**
 * The screen loaded and showing no error: the screenshots of the workspace of 2.5c, 2.5e and 2.5f
 * came out with the error of access, and nobody saw it until the diary (7.0d). Now the capture
 * fails instead, saying what it showed (step 7.1c2).
 */
async function expectReady(page: Page, where: string): Promise<void> {
  await expect(
    page.locator(LOADING).filter({ visible: true }),
    `${where}: sigue cargando`,
  ).toHaveCount(0);
  await expect(page.getByRole('heading', NOT_FOUND), `${where}: página no encontrada`).toHaveCount(
    0,
  );
  const errors = await page.locator(ERRORS).filter({ visible: true }).allInnerTexts();
  expect(errors, `${where} enseña un error`).toEqual([]);
}

function readTarget(): Target {
  const raw = process.env['SCREENSHOTS_TARGET'];
  if (!raw) {
    throw new Error(
      'Lanza las capturas con «npm run screenshots», no con Playwright directamente.',
    );
  }
  return JSON.parse(raw) as Target;
}

function selectScreens({ screens: wanted }: Target): readonly Screen[] {
  if (wanted === 'all') return SCREENS;
  const unknown = wanted.filter((code) => !SCREENS.some((screen) => screen.code === code));
  if (unknown.length) {
    const known = SCREENS.map((screen) => screen.code).join(', ') || 'ninguna';
    throw new Error(
      `Pantalla sin registrar en e2e/screenshots/screens.ts: ${unknown.join(', ')}. Registradas: ${known}.`,
    );
  }
  return SCREENS.filter((screen) => wanted.includes(screen.code));
}
