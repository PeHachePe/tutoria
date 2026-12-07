import { tutorQuota } from './tutor-quota';

const NOW = Date.parse('2026-12-06T12:00:00.000Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('tutorQuota', () => {
  it('counts what is left in the minute and in the last 24 hours', () => {
    expect(tutorQuota([ago(2 * HOUR), ago(10_000), ago(25 * HOUR)], NOW)).toEqual({
      perMinute: 6,
      perDay: 60,
      leftThisMinute: 5,
      leftToday: 58,
      nextAt: null,
    });
  });

  it('says when the next question is freed when none is left', () => {
    const minute = Array.from({ length: 6 }, (_, index) => ago(index * 5_000));
    expect(tutorQuota(minute, NOW)).toMatchObject({
      leftThisMinute: 0,
      nextAt: new Date(NOW - 25_000 + MINUTE).toISOString(),
    });
    const day = Array.from({ length: 60 }, (_, index) => ago(HOUR + index * MINUTE));
    expect(tutorQuota(day, NOW)).toMatchObject({
      leftThisMinute: 6,
      leftToday: 0,
      nextAt: new Date(NOW - HOUR - 59 * MINUTE + 24 * HOUR).toISOString(),
    });
  });
});
