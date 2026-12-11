import type { LiveUpdate } from '../../data/live-service';
import { testEvents } from '../../data/process-event-testing';
import {
  applyLiveUpdate,
  exercisePosition,
  liveState,
  missingHistories,
  withAttemptHistory,
} from './live-state';
import {
  ago,
  GROUP_EXERCISES,
  NOW,
  STUDENTS,
  testAttempt,
  testInteraction,
  testSnapshot,
} from './live-testing';

describe('liveState', () => {
  it('gives every student their attempts and the events of those attempts', () => {
    const attempt = testAttempt('a1', 'ana');
    const run = testEvents.run('a1', NOW);
    const state = liveState(
      testSnapshot({ attempts: [attempt], events: [run, testEvents.paste('unknown', NOW)] }),
    );

    expect(state.students.get('ana')).toEqual({
      student: { id: 'ana', name: 'Ana' },
      attempts: [attempt],
      events: [run],
      interactions: [],
    });
    expect(state.students.get('bea')?.attempts).toEqual([]);
    expect([...state.students.keys()]).toEqual(['ana', 'bea', 'cai']);
  });

  it('gives every student the tutor interactions of their attempts', () => {
    const interaction = testInteraction('a1', NOW);
    const state = liveState(
      testSnapshot({
        attempts: [testAttempt('a1', 'ana')],
        interactions: [interaction, testInteraction('unknown', NOW)],
      }),
    );

    expect(state.students.get('ana')?.interactions).toEqual([interaction]);
    expect(state.students.get('bea')?.interactions).toEqual([]);
  });
});

describe('exercisePosition', () => {
  it('counts the position inside the block of the exercise', () => {
    expect(exercisePosition(GROUP_EXERCISES, 'as2')).toBe(2);
    expect(exercisePosition(GROUP_EXERCISES, 'as3')).toBe(1);
  });

  it('is null for an assignment that is not in the group', () => {
    expect(exercisePosition(GROUP_EXERCISES, 'gone')).toBeNull();
  });
});

describe('applyLiveUpdate', () => {
  const start = liveState(testSnapshot({ attempts: [testAttempt('a1', 'ana')] }));

  it('adds an attempt opened at an assignment of another block of the group', () => {
    const group = liveState(testSnapshot({ exercises: GROUP_EXERCISES }));
    const attempt = testAttempt('a2', 'bea', { assignmentId: 'as3' });

    expect(
      applyLiveUpdate(group, { type: 'attempt', attempt }).students.get('bea')?.attempts,
    ).toEqual([attempt]);
  });

  it('adds an attempt opened at an assignment of the block', () => {
    const attempt = testAttempt('a2', 'bea', { assignmentId: 'as2' });

    const state = applyLiveUpdate(start, { type: 'attempt', attempt });

    expect(state.students.get('bea')?.attempts).toEqual([attempt]);
    expect(state.students.get('ana')).toBe(start.students.get('ana'));
  });

  it('replaces an attempt that changed, without mutating the previous state', () => {
    const changed = testAttempt('a1', 'ana', { status: 'passed' });

    const state = applyLiveUpdate(start, { type: 'attempt', attempt: changed });

    expect(state.students.get('ana')?.attempts).toEqual([changed]);
    expect(start.students.get('ana')?.attempts[0].status).toBe('in_progress');
  });

  it.each([
    ['another group', testAttempt('a3', 'bea', { assignmentId: 'elsewhere' })],
    ['a student of another group', testAttempt('a3', 'zoe')],
    ['no assignment', testAttempt('a3', 'bea', { assignmentId: null })],
  ])('ignores an attempt of %s', (_, attempt) => {
    expect(applyLiveUpdate(start, { type: 'attempt', attempt })).toBe(start);
  });

  it('adds a new event to the student of its attempt', () => {
    const event = testEvents.run('a1', NOW);

    const state = applyLiveUpdate(start, { type: 'event', event });

    expect(state.students.get('ana')?.events).toEqual([event]);
  });

  it('ignores an event of an unknown attempt and an event it already has', () => {
    const event = testEvents.run('a1', NOW);
    const withEvent = applyLiveUpdate(start, { type: 'event', event });

    expect(applyLiveUpdate(start, { type: 'event', event: testEvents.run('x', NOW) })).toBe(start);
    expect(applyLiveUpdate(withEvent, { type: 'event', event })).toBe(withEvent);
  });
});

describe('applyLiveUpdate with tutor interactions', () => {
  const start = liveState(testSnapshot({ attempts: [testAttempt('a1', 'ana')] }));

  it('adds a new interaction to the student of its attempt', () => {
    const interaction = testInteraction('a1', NOW);

    const state = applyLiveUpdate(start, { type: 'interaction', interaction });

    expect(state.students.get('ana')?.interactions).toEqual([interaction]);
    expect(state.students.get('bea')).toBe(start.students.get('bea'));
  });

  it('takes the new rating of an interaction it already has, and only that one', () => {
    const answers = [testInteraction('a1', NOW), { ...testInteraction('a1', NOW), id: 'other' }];
    const withTwo = answers.reduce(
      (state, interaction) => applyLiveUpdate(state, { type: 'interaction', interaction }),
      start,
    );

    const rated = applyLiveUpdate(withTwo, {
      type: 'interaction',
      interaction: { ...answers[0], helpful: false },
    });

    expect(rated.students.get('ana')?.interactions).toEqual([
      { ...answers[0], helpful: false },
      answers[1],
    ]);
    expect(withTwo.students.get('ana')?.interactions[0].helpful).toBeUndefined();
  });

  it('ignores an interaction of an unknown attempt and one it already has', () => {
    const interaction = testInteraction('a1', NOW);
    const withOne = applyLiveUpdate(start, { type: 'interaction', interaction });

    expect(
      applyLiveUpdate(start, { type: 'interaction', interaction: testInteraction('x', NOW) }),
    ).toBe(start);
    expect(applyLiveUpdate(withOne, { type: 'interaction', interaction })).toBe(withOne);
  });
});

describe('missingHistories (4.1d)', () => {
  const start = liveState(testSnapshot({ attempts: [testAttempt('a1', 'ana')] }));
  /** When the snapshot was read: attempts started before it had a history it did not read. */
  const since = ago(5);

  it('names the unknown attempt of an event or a tutor interaction, once', () => {
    const updates: LiveUpdate[] = [
      { type: 'event', event: testEvents.hint('old', NOW) },
      { type: 'interaction', interaction: testInteraction('old', NOW) },
      { type: 'interaction', interaction: testInteraction('other', NOW) },
    ];

    expect(missingHistories(start, updates, since)).toEqual(['old', 'other']);
  });

  it('names an attempt of the group that enters with a change and started before the snapshot', () => {
    const attempt = testAttempt('old', 'bea', { startedAt: ago(90), updatedAt: NOW });

    expect(missingHistories(start, [{ type: 'attempt', attempt }], since)).toEqual(['old']);
  });

  it('names nothing for what it knows, a new attempt or an attempt of another group', () => {
    const updates: LiveUpdate[] = [
      { type: 'event', event: testEvents.run('a1', NOW) },
      { type: 'interaction', interaction: testInteraction('a1', NOW) },
      { type: 'attempt', attempt: testAttempt('a1', 'ana', { startedAt: ago(90) }) },
      { type: 'attempt', attempt: testAttempt('new', 'bea', { startedAt: NOW }) },
      { type: 'attempt', attempt: testAttempt('x', 'zoe', { startedAt: ago(90) }) },
    ];

    expect(missingHistories(start, updates, since)).toEqual([]);
  });

  it('names nothing for the events of an attempt that a previous change brought', () => {
    const updates: LiveUpdate[] = [
      { type: 'attempt', attempt: testAttempt('new', 'bea', { startedAt: NOW }) },
      { type: 'event', event: testEvents.run('new', NOW) },
    ];

    expect(missingHistories(start, updates, since)).toEqual([]);
  });
});

describe('withAttemptHistory (4.1d)', () => {
  const start = liveState(testSnapshot({ attempts: [testAttempt('a1', 'ana')] }));

  it('adds the attempt with its events and tutor interactions to its student', () => {
    const attempt = testAttempt('old', 'bea', { startedAt: ago(90) });
    const hint = testEvents.hint('old', ago(80));
    const interaction = testInteraction('old', ago(80));

    const state = withAttemptHistory(start, {
      attempt,
      events: [hint],
      interactions: [interaction],
    });

    expect(state.students.get('bea')).toEqual({
      student: STUDENTS[1],
      attempts: [attempt],
      events: [hint],
      interactions: [interaction],
    });
    expect(state.students.get('ana')).toBe(start.students.get('ana'));
  });

  it('keeps what it already has and the newer version of the attempt', () => {
    const run = testEvents.run('a1', NOW);
    const interaction = testInteraction('a1', NOW);
    const known = applyLiveUpdate(applyLiveUpdate(start, { type: 'event', event: run }), {
      type: 'interaction',
      interaction,
    });
    const hint = testEvents.hint('a1', ago(10));
    const older = testAttempt('a1', 'ana', { updatedAt: ago(30), status: 'tests_failed' });

    const state = withAttemptHistory(known, {
      attempt: older,
      events: [hint, run],
      interactions: [interaction],
    });

    expect(state.students.get('ana')).toMatchObject({
      attempts: known.students.get('ana')?.attempts,
      events: [run, hint],
      interactions: [interaction],
    });
  });

  it('takes the attempt it reads when it is newer than the one it has', () => {
    const newer = testAttempt('a1', 'ana', { updatedAt: NOW, status: 'passed' });

    const state = withAttemptHistory(start, { attempt: newer, events: [], interactions: [] });

    expect(state.students.get('ana')?.attempts).toEqual([newer]);
  });

  it.each([
    ['another group', testAttempt('x', 'bea', { assignmentId: 'elsewhere' })],
    ['a student of another group', testAttempt('x', 'zoe')],
  ])('leaves the very same state with an attempt of %s', (_, attempt) => {
    expect(withAttemptHistory(start, { attempt, events: [], interactions: [] })).toBe(start);
  });
});
