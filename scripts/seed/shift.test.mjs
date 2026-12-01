import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { demoShiftDays, schoolYearOf, shiftSeed, shiftTimestamp } from './shift.mjs';

describe('demoShiftDays', () => {
  it('moves the seed day whole weeks, to the last same weekday on or before the demo', () => {
    // Wednesday 11/11/2026 → Wednesday 2/12/2026, the day before a Thursday demo
    assert.equal(demoShiftDays('2026-11-11', '2026-12-03'), 21);
    // On the same weekday, the demo day itself
    assert.equal(demoShiftDays('2026-11-11', '2026-12-02'), 21);
    // Six days later is still the same week: never after the demo
    assert.equal(demoShiftDays('2026-11-11', '2026-12-08'), 21);
  });

  it('does not move it on the seed day, and moves it back before it', () => {
    assert.equal(demoShiftDays('2026-11-11', '2026-11-11'), 0);
    assert.equal(demoShiftDays('2026-11-11', '2026-11-10'), -7);
  });

  it('refuses a demo in another school year, whose classes the seed does not have', () => {
    assert.throws(() => demoShiftDays('2026-11-11', '2027-09-01'), RangeError);
    assert.throws(() => demoShiftDays('2026-11-11', '2026-08-31'), RangeError);
    assert.equal(demoShiftDays('2026-11-11', '2027-08-31'), 287);
  });
});

describe('schoolYearOf', () => {
  it('starts each school year on 1 September', () => {
    assert.equal(schoolYearOf('2026-09-01'), 2026);
    assert.equal(schoolYearOf('2027-08-31'), 2026);
    assert.equal(schoolYearOf('2026-08-31'), 2025);
  });
});

describe('shiftTimestamp', () => {
  it('moves an instant whole days', () => {
    assert.equal(shiftTimestamp('2026-11-20T22:59:00.000Z', 21), '2026-12-11T22:59:00.000Z');
  });

  it('keeps the local time of Madrid across a change of time', () => {
    // 10:00 in summer time (UTC+2) is still 10:00 in winter time (UTC+1)
    assert.equal(shiftTimestamp('2026-10-06T08:00:00.000Z', 21), '2026-10-27T09:00:00.000Z');
    // And back: 23:59 in winter time is 23:59 in summer time
    assert.equal(shiftTimestamp('2027-03-26T22:59:00.000Z', 7), '2027-04-02T21:59:00.000Z');
  });
});

describe('shiftSeed', () => {
  const seed = {
    users: [{ id: 'u1', createdAt: '2026-09-01T08:00:00.000Z', name: '2026-09-01T08:00:00.000Z.' }],
    attempts: [
      { id: 'a1', startedAt: '2026-11-05T10:00:00.000Z', submittedAt: null, finalScore: 1 },
    ],
    events: [{ id: 'e1', timestamp: '2026-11-05T10:03:00.000Z', detail: { at: '2026-11-05' } }],
    aiProvider: { model: 'm', timeoutMs: 10_000 },
  };

  it('moves every timestamp of every table', () => {
    const shifted = shiftSeed(seed, 7);
    assert.equal(shifted.users[0].createdAt, '2026-09-08T08:00:00.000Z');
    assert.equal(shifted.attempts[0].startedAt, '2026-11-12T10:00:00.000Z');
    assert.equal(shifted.events[0].timestamp, '2026-11-12T10:03:00.000Z');
  });

  it('leaves everything else as it is: texts, nulls, numbers, jsonb and the settings', () => {
    const shifted = shiftSeed(seed, 7);
    assert.equal(shifted.users[0].name, seed.users[0].name);
    assert.equal(shifted.attempts[0].submittedAt, null);
    assert.equal(shifted.attempts[0].finalScore, 1);
    assert.equal(shifted.events[0].detail, seed.events[0].detail);
    assert.equal(shifted.aiProvider, seed.aiProvider);
  });

  it('returns the same seed without a shift', () => {
    assert.equal(shiftSeed(seed, 0), seed);
  });
});
