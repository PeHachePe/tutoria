import { Provider } from '@angular/core';
import { MAT_SNACK_BAR_DEFAULT_OPTIONS } from '@angular/material/snack-bar';

/** How long a notice stays: enough to read two lines and reach «Deshacer» with the keyboard. */
export const SNACK_BAR_DURATION_MS = 6000;

/**
 * A notice whose result is not all in sight, such as blocks copied at the end of a long list
 * (5.2f): time to look at it before «Deshacer» goes.
 */
export const LONG_SNACK_BAR_DURATION_MS = 10_000;

/**
 * How long every notice of the app stays (4.3): what an action did when nothing else on the screen
 * shows it, such as a deleted exercise. Once, at the root (`app.config.ts`), so that no notice is
 * left open: by area, those of a root service or of a new area never closed (7.4k4a, D-021). A
 * notice that needs longer says its own duration.
 */
export function provideSnackBarDefaults(): Provider {
  return { provide: MAT_SNACK_BAR_DEFAULT_OPTIONS, useValue: { duration: SNACK_BAR_DURATION_MS } };
}
