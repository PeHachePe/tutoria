// Moves the dates of the seed to the day of a demo (step 7.2d, D-110): whole weeks, so every date
// keeps its weekday, and in the local time of the school, so 23:59 stays 23:59.

/** The time zone of the school whose classes the seed describes. */
export const SEED_TIME_ZONE = 'Europe/Madrid';

export const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
export const DAYS_PER_WEEK = 7;
/** School years start in September (month 9). */
const SCHOOL_YEAR_FIRST_MONTH = 9;
/** A whole timestamp as the fixtures write them, never a date inside a text. */
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const UTC_OFFSET = /^GMT(?:([+-])(\d{2}):(\d{2}))?$/;

/** The year a school year starts (2026 for 2026/27) of a day such as `2026-11-11`. */
export function schoolYearOf(day) {
  const [year, month] = day.split('-').map(Number);
  return month >= SCHOOL_YEAR_FIRST_MONTH ? year : year - 1;
}

/**
 * The days to move the seed, in whole weeks, so that its day falls on the last same weekday on or
 * before the demo: the demo never sees as past what the seed has as future. A demo in another
 * school year is refused, because the classes of the seed belong to theirs.
 */
export function demoShiftDays(seedDay, demoDay) {
  if (schoolYearOf(seedDay) !== schoolYearOf(demoDay)) {
    throw new RangeError(
      `The demo (${demoDay}) is in another school year than the seed (${seedDay}).`,
    );
  }
  const days = (Date.parse(demoDay) - Date.parse(seedDay)) / DAY_MS;
  return Math.floor(days / DAYS_PER_WEEK) * DAYS_PER_WEEK;
}

/** An instant moved whole days, at the same local time of the school. */
export function shiftTimestamp(iso, days) {
  const time = Date.parse(iso);
  const moved = time + days * DAY_MS;
  const correction = (utcOffsetMinutes(time) - utcOffsetMinutes(moved)) * MINUTE_MS;
  return new Date(moved + correction).toISOString();
}

/** The seed with every timestamp of its tables moved; jsonb values and settings stay as they are. */
export function shiftSeed(seed, days) {
  if (days === 0) {
    return seed;
  }
  const shiftRow = (row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        typeof value === 'string' && TIMESTAMP.test(value) ? shiftTimestamp(value, days) : value,
      ]),
    );
  return Object.fromEntries(
    Object.entries(seed).map(([key, value]) => [
      key,
      Array.isArray(value) ? value.map(shiftRow) : value,
    ]),
  );
}

function utcOffsetMinutes(time) {
  const name = new Intl.DateTimeFormat('en-US', {
    timeZone: SEED_TIME_ZONE,
    timeZoneName: 'longOffset',
  })
    .formatToParts(time)
    .find(({ type }) => type === 'timeZoneName').value;
  const [, sign, hours, minutes] = UTC_OFFSET.exec(name);
  const offset = Number(hours ?? 0) * 60 + Number(minutes ?? 0);
  return sign === '-' ? -offset : offset;
}
