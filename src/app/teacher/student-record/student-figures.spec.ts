import {
  blockFigures,
  hintsPerExercise,
  progressOf,
  studentPatterns,
  studentTrend,
} from './student-figures';
import {
  recordAttempt,
  recordBlockOf,
  recordExercise,
  recordGroup,
} from '../../data/student-record-testing';

describe('student figures', () => {
  describe('blockFigures', () => {
    it('counts the exercises, those started and solved, and the hints and runs of those started', () => {
      const figures = blockFigures(
        recordBlockOf('Tema 1', [
          recordExercise('a', recordAttempt('a', { hints: 2, runs: 4 })),
          recordExercise('b', recordAttempt('b', { status: 'passed', hints: 1, runs: 1 })),
          recordExercise(
            'c',
            recordAttempt('c', {
              status: 'tests_failed',
              hints: 0,
              runs: 5,
              startedAt: '2026-10-08T08:00:00.000Z',
              updatedAt: '2026-10-09T08:00:00.000Z',
            }),
          ),
          recordExercise('d', null),
        ]),
      );

      expect(figures).toEqual({
        exercises: 4,
        started: 3,
        solved: 2,
        hints: 3,
        runs: 10,
        firstAt: '2026-10-06T08:00:00.000Z',
        lastAt: '2026-10-09T08:00:00.000Z',
      });
      expect(hintsPerExercise(figures)).toBe(1);
    });

    it('has no dates nor hints per exercise without anything started', () => {
      const figures = blockFigures(recordBlockOf('Tema 1', [recordExercise('a', null)]));

      expect(figures).toMatchObject({ started: 0, firstAt: null, lastAt: null });
      expect(hintsPerExercise(figures)).toBe(0);
    });
  });

  describe('progressOf', () => {
    it('counts each exercise of the group by the status of its attempt that counts', () => {
      const progress = progressOf(
        recordGroup({
          blocks: [
            recordBlockOf('Tema 1', [
              recordExercise('a'),
              recordExercise('b', recordAttempt('b', { status: 'passed' })),
            ]),
            recordBlockOf('Tema 2', [
              recordExercise('c', recordAttempt('c', { status: 'tests_failed' })),
              recordExercise('d', recordAttempt('d', { status: 'in_progress' })),
              recordExercise('e', null),
              recordExercise('f', null),
            ]),
          ],
        }),
      );

      expect(progress).toEqual({
        total: 6,
        solved: 2,
        counts: { submitted: 1, passed: 1, tests_failed: 1, in_progress: 1, not_started: 2 },
      });
    });
  });

  describe('studentTrend', () => {
    const block = (id: string, hints: number[]) =>
      recordBlockOf(
        id,
        hints.map((count, index) =>
          recordExercise(`${id}-${index}`, recordAttempt(`${id}-${index}`, { hints: count })),
        ),
      );

    it('compares the first and the last block started', () => {
      expect(
        studentTrend([
          block('Tema 1', [2, 2]),
          recordBlockOf('Sin empezar', [recordExercise('x', null)]),
          block('Tema 2', [1, 0]),
        ]),
      ).toEqual({ kind: 'falling', first: 2, last: 0.5 });
      expect(studentTrend([block('Tema 1', [0]), block('Tema 2', [1])])).toMatchObject({
        kind: 'rising',
      });
      expect(studentTrend([block('Tema 1', [1]), block('Tema 2', [1, 1])])).toMatchObject({
        kind: 'steady',
      });
    });

    it('is null with fewer than two blocks started', () => {
      expect(
        studentTrend([block('Tema 1', [2]), recordBlockOf('Tema 2', [recordExercise('x', null)])]),
      ).toBeNull();
    });
  });

  describe('studentPatterns', () => {
    it('describes what stands out, each fact with its exercises in order', () => {
      const stuck = recordExercise(
        'Suma',
        recordAttempt('s', { stuck: true, hintLevel: 3, hints: 3 }),
      );
      const practised = recordExercise('Tabla', recordAttempt('t'), { repetitions: 2 });
      const pasted = recordExercise(
        'Palíndromo',
        recordAttempt('p', { pastedChars: 420, runs: 1 }),
      );
      const called = recordExercise(
        'Vocales',
        recordAttempt('v', { status: 'tests_failed', stuck: true, helpRequests: 2 }),
      );

      const patterns = studentPatterns(
        recordGroup({
          blocks: [
            recordBlockOf('Tema 1', [stuck, practised]),
            recordBlockOf('Tema 2', [pasted, called, recordExercise('x', null)]),
          ],
        }),
      );

      expect(patterns).toEqual([
        { kind: 'stuck', exercises: [stuck, called] },
        { kind: 'paste_submit', exercises: [pasted] },
        { kind: 'top_hint', exercises: [stuck] },
        { kind: 'help', exercises: [called] },
        { kind: 'practice', exercises: [practised] },
      ]);
    });

    it('sees no paste in a submission run enough, in one not submitted or in a short one', () => {
      const patterns = studentPatterns(
        recordGroup({
          blocks: [
            recordBlockOf('Tema 1', [
              recordExercise('a', recordAttempt('a', { pastedChars: 420, runs: 3 })),
              recordExercise(
                'b',
                recordAttempt('b', { pastedChars: 420, runs: 0, status: 'passed' }),
              ),
              recordExercise('c', recordAttempt('c', { pastedChars: 99, runs: 0 })),
            ]),
          ],
        }),
      );

      expect(patterns).toEqual([]);
    });
  });
});
