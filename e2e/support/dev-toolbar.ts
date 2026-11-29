import { expect, type Page } from '@playwright/test';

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
export type FailableOperation = 'La conversación del tutor';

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
