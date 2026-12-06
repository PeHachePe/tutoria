import { InjectionToken, signal, type WritableSignal } from '@angular/core';

/**
 * Whether the floating mascot is open, for the whole area of the student (7.4k3, D-146): the mascot
 * of the general conversation and that of an exercise read it, so entering or leaving an exercise
 * leaves it as it was. Only a flag in memory, not a store (§4.5): the area provides it with
 * `provideMascotOpen()`; a teacher's try of an exercise (4.3e) has none, and keeps its own.
 */
export const MASCOT_OPEN = new InjectionToken<WritableSignal<boolean>>('MASCOT_OPEN');

/** Folded until the student opens it. */
export function provideMascotOpen() {
  return { provide: MASCOT_OPEN, useFactory: () => signal(false) };
}
