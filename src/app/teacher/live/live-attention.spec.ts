import type { Attempt, StoredAttemptStatus } from '../../data/attempt';
import type { ProcessEvent } from '../../data/process-event';
import { testEvents as e } from '../../data/process-event-testing';
import type { TutorInteraction } from '../../data/tutor';
import {
  ATTENTION_ORDER,
  attentionReason,
  CHAT_STUCK_MESSAGES,
  failingTest,
  HINT_RUSH_COUNT,
  UNHELPFUL_ANSWERS,
} from './live-attention';
import { ago, BLOCK_EXERCISES, testInteraction } from './live-testing';

const THRESHOLDS = { maxRepeatedFailures: 3 };
const TESTS = BLOCK_EXERCISES[0].tests;

const open = (status: StoredAttemptStatus = 'tests_failed'): Pick<Attempt, 'status'> => ({
  status,
});

const reason = (
  events: readonly ProcessEvent[],
  interactions: readonly TutorInteraction[] = [],
  status: StoredAttemptStatus = 'tests_failed',
) => attentionReason(open(status), events, interactions, THRESHOLDS);

const stuck = (at: number) =>
  testInteraction('a1', at, {
    trigger: 'question',
    studentMessage: 'No sé cómo seguir',
  });

/** An answer of the tutor the student rated with a thumb («¿Te ha ayudado?», 7.4i4). */
const rated = (at: number, helpful: boolean) =>
  testInteraction('a1', at, { trigger: 'hint', helpful });

describe('attentionReason', () => {
  it('has no reason without anything to look at', () => {
    expect(reason([])).toBeNull();
  });

  describe('a call to the teacher (7.4h3)', () => {
    it('says the student called, why and since when', () => {
      const events = [e.run('a1', ago(9), ['t1']), e.helpRequested('a1', ago(2), 'statement')];

      expect(reason(events)).toEqual({ kind: 'called', reason: 'statement', since: ago(2) });
    });

    it('ends when the student takes it back, and a new call comes back', () => {
      const cancelled = [e.helpRequested('a1', ago(5)), e.helpCancelled('a1', ago(4))];

      expect(reason(cancelled)).toBeNull();
      expect(reason([...cancelled, e.helpRequested('a1', ago(1), 'other')])).toEqual({
        kind: 'called',
        reason: 'other',
        since: ago(1),
      });
    });

    it('goes before every other reason', () => {
      const failing = [4, 3, 2].map((minutes) => e.run('a1', ago(minutes), ['t1']));

      expect(reason([...failing, e.helpRequested('a1', ago(1))])?.kind).toBe('called');
    });

    it('waits with every test passed too, but not once submitted', () => {
      const call = [e.run('a1', ago(3)), e.helpRequested('a1', ago(1))];

      expect(reason(call, [], 'passed')?.kind).toBe('called');
      expect(reason(call, [], 'in_progress')?.kind).toBe('called');
      expect(reason(call, [], 'submitted')).toBeNull();
    });
  });

  it('says the hints ran out when a run fails after the last hint level', () => {
    const events = [e.hint('a1', ago(9), 3), e.run('a1', ago(8), ['t1']), e.run('a1', ago(6))];

    expect(reason(events)).toEqual({ kind: 'hints_exhausted', since: ago(8) });
  });

  it('needs a failing run after the last hint and the attempt with failed tests', () => {
    const before = [e.run('a1', ago(9), ['t1']), e.hint('a1', ago(8), 3)];
    const passed = [e.hint('a1', ago(8), 3), e.run('a1', ago(6))];

    expect(reason(before)).toBeNull();
    expect(reason(passed, [], 'passed')).toBeNull();
    expect(reason([e.hint('a1', ago(8), 3), e.run('a1', ago(6), ['t1'])], [], 'in_progress')).toBe(
      null,
    );
  });

  it('says the same test fails again and again, since the run that reached the threshold', () => {
    const events = [4, 3, 2, 1].map((minutes) => e.run('a1', ago(minutes), ['t1']));

    expect(reason(events)).toEqual({
      kind: 'stuck_failures',
      failures: 4,
      askedForHints: false,
      since: ago(2),
    });
  });

  it('says whether the student asked for hints while failing', () => {
    const events = [e.hint('a1', ago(5)), ...[3, 2, 1].map((m) => e.run('a1', ago(m), ['t1']))];

    expect(reason(events)).toMatchObject({ kind: 'stuck_failures', askedForHints: true });
  });

  it('says the student told the tutor twice that they cannot go on, since the second time', () => {
    expect(reason([], [stuck(ago(5)), stuck(ago(3))])).toEqual({
      kind: 'chat_stuck',
      messages: CHAT_STUCK_MESSAGES,
      since: ago(3),
    });
  });

  it('counts every message of the streak, still since the one that reached it', () => {
    expect(reason([], [stuck(ago(5)), stuck(ago(3)), stuck(ago(1))])).toEqual({
      kind: 'chat_stuck',
      messages: 3,
      since: ago(3),
    });
  });

  it('does not count a single message', () => {
    expect(reason([], [stuck(ago(1))])).toBeNull();
  });

  it('cuts the streak with a hint or a question that is not being stuck', () => {
    const hint = testInteraction('a1', ago(4));
    const question = testInteraction('a1', ago(4), {
      trigger: 'question',
      studentMessage: '¿Qué es un bucle?',
    });

    expect(reason([], [stuck(ago(5)), hint, stuck(ago(3))])).toBeNull();
    expect(reason([], [stuck(ago(5)), question, stuck(ago(3))])).toBeNull();
  });

  it('does not cut the streak with an intervention of the tutor', () => {
    const proactive = testInteraction('a1', ago(4), { trigger: 'proactive' });

    expect(reason([], [stuck(ago(3)), proactive, stuck(ago(5))])).toMatchObject({
      kind: 'chat_stuck',
      messages: 2,
    });
  });

  it('says the student asks for hints in a row without running the tests', () => {
    const hints = [5, 4, 3].map((minutes) => e.hint('a1', ago(minutes)));

    expect(reason(hints, [], 'in_progress')).toEqual({
      kind: 'hint_rush',
      hints: HINT_RUSH_COUNT,
      since: ago(3),
    });
  });

  it('only counts the hints after the latest run', () => {
    const events = [e.hint('a1', ago(9)), e.run('a1', ago(6)), e.hint('a1', ago(5))];
    const after = [...events, e.hint('a1', ago(4)), e.hint('a1', ago(3))];

    expect(reason(events, [], 'in_progress')).toBeNull();
    expect(reason(after, [], 'in_progress')).toMatchObject({ kind: 'hint_rush', hints: 3 });
  });

  describe('answers that did not help («¿Te ha ayudado?», 7.4i4)', () => {
    it('waits until the student says it of two answers, and says since when', () => {
      const one = [rated(ago(8), false)];
      const two = [...one, rated(ago(6), false)];

      expect(reason([], one)).toBeNull();
      expect(reason([], two)).toEqual({
        kind: 'unhelpful_answers',
        answers: UNHELPFUL_ANSWERS,
        since: ago(6),
      });
    });

    it('counts the latest in a row, and a thumb up closes it', () => {
      const three = [rated(ago(9), false), rated(ago(8), false), rated(ago(7), false)];

      expect(reason([], three)).toMatchObject({ answers: 3, since: ago(8) });
      expect(reason([], [...three, rated(ago(6), true)])).toBeNull();
      expect(reason([], [rated(ago(9), true), rated(ago(8), false)])).toBeNull();
    });

    it('does not count the answers the student said nothing about', () => {
      const silent = testInteraction('a1', ago(7), { trigger: 'hint' });

      expect(reason([], [rated(ago(9), false), silent, rated(ago(8), false)])).toMatchObject({
        answers: 2,
      });
    });
  });

  describe('when several reasons hold, in the order of the queue', () => {
    const failing = [4, 3, 2].map((minutes) => e.run('a1', ago(minutes), ['t1']));
    const chat = [stuck(ago(5)), stuck(ago(4))];
    const rush = [e.hint('a1', ago(1.5)), e.hint('a1', ago(1.2)), e.hint('a1', ago(1.1))];

    it('puts the hints that ran out before the failures', () => {
      const events = [e.hint('a1', ago(5), 3), ...failing];

      expect(reason(events)?.kind).toBe('hints_exhausted');
    });

    it('puts the failures before the chat', () => {
      expect(reason(failing, chat)?.kind).toBe('stuck_failures');
    });

    it('puts the chat before the answers that did not help', () => {
      // The thumbs come first: a hint after them would cut the streak of the chat
      const unhelpful = [rated(ago(7), false), rated(ago(6), false)];

      expect(reason([], [...unhelpful, ...chat])?.kind).toBe('chat_stuck');
    });

    it('puts the answers that did not help before the hints in a row', () => {
      expect(reason(rush, [rated(ago(3), false), rated(ago(2), false)])?.kind).toBe(
        'unhelpful_answers',
      );
    });

    it('lists the reasons in that order', () => {
      expect(ATTENTION_ORDER).toEqual([
        'called',
        'hints_exhausted',
        'stuck_failures',
        'chat_stuck',
        'unhelpful_answers',
        'hint_rush',
      ]);
    });
  });

  it('gives no reason for an attempt passed or submitted', () => {
    const failing = [3, 2, 1].map((minutes) => e.run('a1', ago(minutes), ['t1']));

    expect(reason(failing, [stuck(ago(5)), stuck(ago(4))], 'passed')).toBeNull();
    expect(reason(failing, [], 'submitted')).toBeNull();
  });

  it('gives no reason for leaving the window or stopping', () => {
    const events = [e.run('a1', ago(50), ['t1']), e.focusLost('a1', ago(40))];

    expect(reason(events)).toBeNull();
  });
});

describe('failingTest', () => {
  it('is the test failing longest in the latest run', () => {
    const events = [
      e.run('a1', ago(3), ['e1-t2']),
      e.run('a1', ago(2), ['e1-t1', 'e1-t2']),
      e.run('a1', ago(1), ['e1-t1', 'e1-t2']),
    ];

    expect(failingTest(events, TESTS)?.id).toBe('e1-t2');
  });

  it('is the first in the order of the exercise on a tie', () => {
    const events = [e.run('a1', ago(1), ['e1-t3', 'e1-t2'])];

    expect(failingTest(events, TESTS)?.id).toBe('e1-t2');
  });

  it('is null without runs or with every test passed', () => {
    expect(failingTest([], TESTS)).toBeNull();
    expect(failingTest([e.run('a1', ago(2), ['e1-t1']), e.run('a1', ago(1))], TESTS)).toBeNull();
  });
});
