import { DestroyRef, inject, type Signal, signal } from '@angular/core';

/** How often the clock moves on. */
const TICK_MS = 1000;

/**
 * The time now, in milliseconds, as a signal that moves on every second but only while `active()`
 * says someone is counting, so a screen with nothing to count does not redraw each second. It is
 * not up to date between its last tick and the moment `active()` turns true: whoever reads it must
 * bear a second of delay. It stops with the injection context it is created in (a component).
 */
export function createClock(active: () => boolean): Signal<number> {
  const now = signal(Date.now());
  // The clock of a countdown: a timer is an imperative API, so it is the boundary with the signals
  const timer = setInterval(() => {
    if (active()) now.set(Date.now());
  }, TICK_MS);
  inject(DestroyRef).onDestroy(() => clearInterval(timer));
  return now.asReadonly();
}
