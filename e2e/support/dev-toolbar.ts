import { expect, type Page } from '@playwright/test';

/**
 * Hides the dev toolbar and the dev-only parts of a screen (the demo accounts of the login), which
 * are not part of the app: for the screenshots, the manual and what is measured as users see it.
 */
export const HIDE_DEV_ONLY_CSS = 'app-dev-toolbar, [data-dev-only] { display: none !important; }';

/** The failures of «Fallar la siguiente petición», by the label the dev toolbar gives them. */
export type SimulatedFailure =
  | 'Sin conexión'
  | 'Sesión caducada'
  | 'Sin permiso'
  | 'No encontrado'
  | 'Demasiadas peticiones'
  | 'Servicio no disponible'
  | 'Datos no válidos'
  | 'Error desconocido';

/** The requests «Solo en» can aim a failure at, besides any request. */
export type FailableOperation = 'La conversación del tutor' | 'El alta de varios alumnos';

/**
 * Makes the next request of the simulated data fail, as a person trying the error states would:
 * from the dev toolbar of the `demo` build, which is then closed so it covers nothing. With `only`,
 * the next request of that operation, letting the others through.
 */
export async function failNextRequest(
  page: Page,
  failure: SimulatedFailure,
  only?: FailableOperation,
): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Herramientas de desarrollo', exact: true });
  await toggle.click();
  const choices: [string, string][] = [
    ['Solo en', only ?? 'Cualquier petición'],
    ['Fallar la siguiente petición', failure],
  ];
  for (const [field, option] of choices) {
    await page.getByRole('combobox', { name: field }).click();
    await page.getByRole('option', { name: option, exact: true }).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
  }
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
}

/** The latencies of the dev toolbar, by their label. */
export type SimulatedLatency = 'Sin espera' | 'Normal' | 'Lenta';

/**
 * Changes the latency of the simulated network from the dev toolbar in the middle of a test, once
 * the screen has loaded fast: what the page asks for later is slow, to look at it while it waits.
 */
export async function setLatency(page: Page, latency: SimulatedLatency): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Herramientas de desarrollo', exact: true });
  await toggle.click();
  const option = page
    .getByRole('radiogroup', { name: 'Latencia' })
    .getByRole('radio', { name: latency, exact: true });
  await option.click();
  await expect(option).toBeChecked();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
}

/** The buttons of «Simular la clase» in the dev toolbar (the class simulator, 4.1). */
export type SimulatorAction =
  | 'Simular la clase'
  | 'Parar'
  | 'Atascar a un alumno'
  | 'Atascar en el chat'
  | 'Provocar un patrón';

/** Starting and stopping the simulator swap one button for the other. */
const SWAPPED_ACTIONS: Partial<Record<SimulatorAction, SimulatorAction>> = {
  'Simular la clase': 'Parar',
  Parar: 'Simular la clase',
};

/** «Reparto de la clase»: how the simulated students spread over the blocks (4.1d). */
export type SimulationSpread = 'Un bloque' | 'Dos bloques' | 'Cada uno en el suyo';

/**
 * Presses a button of «Simular la clase» in the dev toolbar, as a person trying the live panel
 * would, on the group (and block) of the URL; with `spread`, chooses the spread first. The student
 * is one at random: a test reads who from the screen, never from the seed.
 */
export async function simulate(
  page: Page,
  action: SimulatorAction,
  spread?: SimulationSpread,
): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Herramientas de desarrollo', exact: true });
  await toggle.click();
  if (spread) {
    const option = page
      .getByRole('radiogroup', { name: 'Reparto de la clase' })
      .getByRole('radio', { name: spread, exact: true });
    await option.click();
    await expect(option).toBeChecked();
  }
  await page.getByRole('button', { name: action, exact: true }).click();
  // The simulator is running (or not) before going on
  const swapped = SWAPPED_ACTIONS[action];
  if (swapped) await expect(page.getByRole('button', { name: swapped, exact: true })).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
}
