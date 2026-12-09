/**
 * How long «Pedir pista» makes the student wait after a hint (7.4n1, D-157): a moment to try what it
 * said before asking for a more concrete one, so the three levels are not read in a burst without
 * thinking (productive effort). The server does not enforce it: it is a nudge, not a rule.
 */
export const HINT_WAIT_MS = 20_000;

const SECOND_MS = 1000;

/** What the wait needs of a turn: also a turn loaded from the history. */
export interface HintWaitTurn {
  readonly trigger: string;
  readonly status: string;
  readonly createdAt: string;
}

/**
 * When the student may ask for another hint, as a time in milliseconds; null while no hint has been
 * asked. Computed from the turns, so the wait goes on after reloading. A hint that failed gave no
 * help to think about, so it makes nobody wait.
 */
export function hintWaitEnd(turns: readonly HintWaitTurn[]): number | null {
  const last = turns.filter((turn) => turn.trigger === 'hint' && turn.status !== 'failed').at(-1);
  return last ? Date.parse(last.createdAt) + HINT_WAIT_MS : null;
}

/**
 * The whole seconds left of the wait at `now`: 0 with no wait or once it is over, and never more
 * than the wait, so a clock that has not ticked since the hint was asked does not exaggerate it.
 */
export function hintSecondsLeft(end: number | null, now: number): number {
  if (end === null) return 0;
  return Math.min(HINT_WAIT_MS / SECOND_MS, Math.max(0, Math.ceil((end - now) / SECOND_MS)));
}
