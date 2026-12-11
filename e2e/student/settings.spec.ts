import { expect, test, type Locator, type Page } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { expectNoPageScroll, REFLOW_WIDTH, VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';
import { fakeSpeech, speechLog } from '../support/speech';

const HEADING = { level: 1, name: 'Ajustes' } as const;

async function openSettings(page: Page): Promise<void> {
  await page.goto('/alumno/ajustes');
  await expect(page.getByRole('heading', HEADING)).toBeVisible();
}

function voiceSwitch(page: Page): Locator {
  return page.getByRole('switch', { name: 'Hablar con el tutor por voz' });
}

async function turnVoiceOn(page: Page): Promise<void> {
  await voiceSwitch(page).click();
  await expect(page.getByRole('region', { name: 'Voz' })).toBeVisible();
}

/** The parts of the mascots drawn in the page: the accessories carry a data-testid (4.8). */
function bowTies(page: Page): Locator {
  return page.getByRole('main').getByTestId('mascot-bow-tie');
}

// The settings of the student (ficha 05, steps 1.9, 6.1a, 6.1b and 7.0a)
test.describe('ajustes', () => {
  test('accesibilidad: pasa axe en cada ancho, y con la voz activada', A11Y, async ({ page }) => {
    test.slow();
    await fakeSpeech(page, { recognition: 'downloadable' });
    await startAs(page, USERS.student);
    await openSettings(page);
    for (const { name, width, height } of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await expectNoAxeViolations(page, name);
    }

    await turnVoiceOn(page);
    await page.getByRole('button', { name: /^Ver todas las voces/ }).click();
    await expectNoAxeViolations(page, 'con la voz activada y todas las voces');
  });

  test('cada ajuste sigue tras recargar, y otro alumno tiene los suyos', async ({ page }) => {
    await startAs(page, USERS.student);
    await openSettings(page);
    await page.getByRole('radio', { name: 'Oscuro' }).click();
    await page.getByRole('radio', { name: 'Reducidas' }).click();
    await page.getByRole('switch', { name: 'Pajarita de cuadros' }).click();
    await page
      .getByRole('switch', { name: 'El tutor puede escribirme por iniciativa propia' })
      .click();

    await page.reload();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
    await expect(page.getByRole('radio', { name: 'Oscuro' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Reducidas' })).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Pajarita de cuadros' })).not.toBeChecked();
    await expect(
      page.getByRole('switch', { name: 'El tutor puede escribirme por iniciativa propia' }),
    ).not.toBeChecked();

    await page.getByRole('button', { name: 'Menú de usuario' }).click();
    await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
    await page.getByLabel('Correo').fill('hugo.sanchez@tutoria.test');
    await page.getByLabel('Contraseña', { exact: true }).fill('tutoria');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL('/alumno');
    // Hugo has not seen the notice on his registered data yet
    await page.getByRole('button', { name: 'Entendido' }).click();
    await openSettings(page);
    await expect(page.getByRole('radio', { name: 'Completas' })).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Pajarita de cuadros' })).toBeChecked();
  });

  test('quitar la pajarita la quita de la vista previa y del catálogo', async ({ page }) => {
    await startAs(page, USERS.student);
    await openSettings(page);
    await expect(bowTies(page)).toHaveCount(1);

    await page.getByRole('switch', { name: 'Pajarita de cuadros' }).click();
    await expect(bowTies(page)).toHaveCount(0);

    await page.getByRole('link', { name: 'Ejercicios' }).click();
    await expect(page.getByRole('heading', { name: 'Continúa donde lo dejaste' })).toBeVisible();
    await expect(page.getByRole('main').locator('app-mascot')).not.toHaveCount(0);
    await expect(bowTies(page)).toHaveCount(0);
  });

  test('sin el puntero de hueso, sobre la mascota se ve la mano', async ({ page }) => {
    await startAs(page, USERS.student);
    await openSettings(page);
    const preview = page.getByRole('region', { name: 'Mascota' }).locator('app-mascot');
    const cursor = () => preview.evaluate((element) => getComputedStyle(element).cursor);
    expect(await cursor()).toContain('url(');

    await page.getByRole('switch', { name: 'Puntero de hueso al pasar por encima' }).click();

    await expect.poll(cursor).toBe('pointer');
  });

  test('cambiar el idioma recarga la página en él', async ({ page }) => {
    await startAs(page, USERS.student);
    await openSettings(page);

    await page.getByRole('radio', { name: 'English' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('con la voz activada, su tarjeta va a todo el ancho bajo «Reacciones» y «Tutor», que miden lo mismo', async ({
    page,
  }) => {
    await fakeSpeech(page);
    await startAs(page, USERS.student);
    await page.setViewportSize({ width: 1280, height: 720 });
    await openSettings(page);
    await turnVoiceOn(page);

    const box = async (name: string) =>
      (await page.getByRole('region', { name, exact: true }).boundingBox())!;
    const [reactions, tutor, voice] = [
      await box('Reacciones del tutor'),
      await box('Tutor'),
      await box('Voz'),
    ];
    expect(tutor.y).toBeCloseTo(reactions.y, 0);
    expect(tutor.height).toBeCloseTo(reactions.height, 0);
    expect(voice.y).toBeGreaterThan(reactions.y + reactions.height);
    expect(voice.x).toBeCloseTo(Math.min(reactions.x, tutor.x), 0);
    expect(voice.x + voice.width).toBeCloseTo(
      Math.max(reactions.x + reactions.width, tutor.x + tutor.width),
      0,
    );
  });

  test(`no se desplaza de lado a ${REFLOW_WIDTH} px`, async ({ page }) => {
    await fakeSpeech(page);
    await startAs(page, USERS.student);
    await page.setViewportSize({ width: REFLOW_WIDTH, height: 640 });
    await openSettings(page);
    await turnVoiceOn(page);

    await expectNoPageScroll(page, `${REFLOW_WIDTH} px`, { vertical: false });
  });
});

// «Probar una reacción» (1.8, 1.9): with motion, as the rest of the e2e run with reduced motion
test.describe('ajustes: reacciones', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('«Probar una reacción» sigue el modo elegido', async ({ page }) => {
    await startAs(page, USERS.student);
    await openSettings(page);
    const tryButton = page.getByRole('button', { name: 'Probar una reacción' });
    const pieces = page.getByTestId('reaction-overlay').locator('.reaction-piece');

    await tryButton.click();
    await expect.poll(() => pieces.count()).toBeGreaterThan(1);
    await expect(pieces).toHaveCount(0, { timeout: 10_000 });

    await page.getByRole('radio', { name: 'Reducidas' }).click();
    await tryButton.click();
    await expect(pieces).toHaveCount(1);
    await expect(pieces).toHaveCount(0, { timeout: 10_000 });

    await page.getByRole('radio', { name: 'Desactivadas' }).click();
    await expect(tryButton).toBeDisabled();
    await expect(page.getByRole('switch', { name: 'Emojis animados' })).toBeDisabled();
  });
});

// The voice (6.1a, 6.1b) with fake speech synthesis and recognition: no sound and no microphone
test.describe('ajustes: voz', () => {
  test('con la voz apagada no se descarga su código; al activarla, sí', async ({ page }) => {
    await fakeSpeech(page);
    await startAs(page, USERS.student);
    await openSettings(page);
    const scripts: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'script') scripts.push(request.url());
    });
    await page.waitForLoadState('networkidle');
    expect(scripts).toEqual([]);

    await turnVoiceOn(page);

    expect(scripts.length).toBeGreaterThan(0);
  });

  test('marca la voz más natural, y las de broma van tras «Ver todas las voces»', async ({
    page,
  }) => {
    await fakeSpeech(page);
    await startAs(page, USERS.student);
    await openSettings(page);
    await turnVoiceOn(page);
    const voices = page.getByRole('radiogroup', { name: 'Voz del tutor' });

    await expect(voices.getByRole('radio', { name: /^Google español/ })).toBeChecked();
    await expect(voices.getByRole('radio')).toHaveCount(2);

    await page.getByRole('button', { name: 'Ver todas las voces (2 más)' }).click();
    await expect(voices.getByRole('radio', { name: /^Bells/ })).toBeVisible();
    await expect(voices.getByRole('radio', { name: /^Eddy/ })).toBeVisible();
  });

  test('elegir una voz la prueba, «Parar» la calla, y salir de los ajustes también', async ({
    page,
  }) => {
    await fakeSpeech(page);
    await startAs(page, USERS.student);
    await openSettings(page);
    await turnVoiceOn(page);

    await page.getByRole('radio', { name: /^Mónica/ }).click();
    await expect.poll(async () => (await speechLog(page)).speaking).toBe(true);
    expect((await speechLog(page)).spoken).toHaveLength(1);

    await page.getByRole('button', { name: /^Parar/ }).click();
    await expect.poll(async () => (await speechLog(page)).speaking).toBe(false);
    await expect(page.getByRole('button', { name: 'Probar la voz Mónica' })).toBeVisible();

    await page.getByRole('button', { name: 'Probar la voz Google español' }).click();
    await expect.poll(async () => (await speechLog(page)).speaking).toBe(true);
    await page.getByRole('link', { name: 'Ejercicios' }).click();
    await expect.poll(async () => (await speechLog(page)).speaking).toBe(false);
  });

  test('«Reconocer la voz en este equipo» lo descarga y lo dice con el foco en su título', async ({
    page,
  }) => {
    await fakeSpeech(page, { recognition: 'downloadable' });
    await startAs(page, USERS.student);
    await openSettings(page);
    await turnVoiceOn(page);
    await expect(
      page.getByText('En el servicio de tu navegador, que recibe el audio para transcribirlo'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Reconocer la voz en este equipo' }).click();

    await expect(page.getByText('En este equipo: el audio no sale de él')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dónde se transcribe tu voz' })).toBeFocused();
    expect((await speechLog(page)).installs).toEqual(['es-ES']);
  });

  test('sin reconocimiento de voz, dicen que se puede escuchar y escribir, y lo que pide reconocerla dice por qué no', async ({
    page,
  }) => {
    await fakeSpeech(page, { recognition: 'none' });
    await startAs(page, USERS.student);
    await openSettings(page);
    await turnVoiceOn(page);

    await expect(
      page.getByText('Tu navegador no reconoce la voz: puedes escuchar al tutor y escribirle'),
    ).toBeVisible();
    // In sight, disabled and struck through, the reason in place of its hint (D-163)
    const interrupt = page.getByRole('switch', { name: 'Interrumpir al tutor hablando' });
    await expect(interrupt).toHaveAttribute('aria-disabled', 'true');
    await expect(interrupt).toHaveAccessibleDescription(/Tu navegador no reconoce la voz/);
  });

  test('sin reconocimiento de voz, «Interrumpir al tutor con la tecla Control» y «Tono de llamada» salen tachados con el motivo (7.4n7a)', async ({
    page,
  }) => {
    await fakeSpeech(page, { recognition: 'none' });
    await startAs(page, USERS.student);
    await openSettings(page);
    await turnVoiceOn(page);

    const control = page.getByRole('switch', { name: 'Interrumpir al tutor con la tecla Control' });
    await expect(control).toHaveAttribute('aria-disabled', 'true');
    await expect(control).toHaveAccessibleDescription(/Tu navegador no reconoce la voz/);
    const rings = page.getByRole('radiogroup', { name: 'Tono de llamada' });
    for (const ring of await rings.getByRole('radio').all()) {
      await expect(ring).toBeDisabled();
    }
    // The reason describes the group, in place of its hint
    await expect(rings).toHaveAccessibleDescription(/Tu navegador no reconoce la voz/);
  });
});
