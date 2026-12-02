import type { RunResult, TestResult } from '../../../data/attempt';
import { errorMarks } from './error-marks';

function test(overrides: Partial<TestResult>): TestResult {
  return { testId: 't', passed: false, timeout: false, input: [[]], ...overrides };
}

function run(results: readonly TestResult[], loadError?: RunResult['loadError']): RunResult {
  return { status: 'tests_failed', results, ...(loadError ? { loadError } : {}) };
}

describe('errorMarks (2.4)', () => {
  it('marks the line where the code did not load', () => {
    expect(errorMarks(run([], { kind: 'invalid_code', message: 'SyntaxError', line: 3 }))).toEqual([
      { line: 3, kind: 'error' },
    ]);
  });

  it('marks each line where a visible example threw, once', () => {
    const results = [
      test({ error: 'TypeError', line: 4 }),
      test({ passed: true }),
      test({ error: 'TypeError', line: 4 }),
      test({ error: 'RangeError', line: 2 }),
    ];

    expect(errorMarks(run(results))).toEqual([
      { line: 4, kind: 'error' },
      { line: 2, kind: 'error' },
    ]);
  });

  it('marks nothing for hidden checks, whose error the student does not see', () => {
    expect(errorMarks(run([test({ input: undefined, error: 'TypeError', line: 4 })]))).toEqual([]);
  });

  it('marks nothing without a line: a wrong value, or an engine that does not say it', () => {
    const results = [test({ actual: 1 }), test({ error: 'TypeError' })];

    expect(errorMarks(run(results, { kind: 'missing_function' }))).toEqual([]);
  });
});
