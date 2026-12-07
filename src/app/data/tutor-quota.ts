import { TUTOR_CALLS_PER_DAY, TUTOR_CALLS_PER_MINUTE } from './tutor/tutor-contract';

/** How many questions the student may still ask the tutor (`getTutorQuota`, 7.4k4). */
export interface TutorQuota {
  readonly perMinute: number;
  readonly perDay: number;
  readonly leftThisMinute: number;
  readonly leftToday: number;
  /** When the next question is freed, if none is left now; null otherwise. */
  readonly nextAt: string | null;
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/**
 * What is left of the limits of the tutor (D-063, D-138), from when the student's turns were counted
 * in the last 24 hours: the same windows the Edge Function uses, for every conversation at once.
 */
export function tutorQuota(requestedAt: readonly string[], now: number): TutorQuota {
  const times = requestedAt
    .map((at) => Date.parse(at))
    .filter((at) => at > now - DAY_MS)
    .sort((a, b) => a - b);
  const lastMinute = times.filter((at) => at > now - MINUTE_MS);
  const leftThisMinute = Math.max(TUTOR_CALLS_PER_MINUTE - lastMinute.length, 0);
  const leftToday = Math.max(TUTOR_CALLS_PER_DAY - times.length, 0);
  const freedAt = [
    leftToday === 0 ? times[times.length - TUTOR_CALLS_PER_DAY] + DAY_MS : 0,
    leftThisMinute === 0 ? lastMinute[lastMinute.length - TUTOR_CALLS_PER_MINUTE] + MINUTE_MS : 0,
  ];
  const nextAt = Math.max(...freedAt);
  return {
    perMinute: TUTOR_CALLS_PER_MINUTE,
    perDay: TUTOR_CALLS_PER_DAY,
    leftThisMinute,
    leftToday,
    nextAt: nextAt ? new Date(nextAt).toISOString() : null,
  };
}
