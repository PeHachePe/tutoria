import type { Test } from '../exercise';
import {
  appendLog,
  buildRunResult,
  checkRunTests,
  decodeRunResult,
  decodeRunValue,
  encodeRunResult,
  encodeRunValue,
  formatLog,
  outputsEqual,
  MAX_CHECK_TESTS,
  MAX_LOG_LINE_CHARS,
  MAX_LOG_LINES,
  runEventDetail,
  type RunResult,
  solutionCheckOf,
} from './run-result';

function test(id: string, input: unknown[], expectedOutput: unknown, isHidden = false): Test {
  return { id, exerciseId: 'e', input, expectedOutput, isHidden, position: 0 };
}

const TESTS = [test('t1', [[1, 2, 3]], 6), test('t2', [[]], 0), test('t3', [[7, -3, 1]], 5, true)];

describe('buildRunResult', () => {
  it('passes the attempt when every test, visible and hidden, gets its expected value', () => {
    const result = buildRunResult(TESTS, {
      outcomes: [
        { ok: true, value: 6 },
        { ok: true, value: 0 },
        { ok: true, value: 5 },
      ],
    });

    expect(result).toEqual({
      status: 'passed',
      results: [
        { testId: 't1', passed: true, timeout: false, input: [[1, 2, 3]], expected: 6, actual: 6 },
        { testId: 't2', passed: true, timeout: false, input: [[]], expected: 0, actual: 0 },
        { testId: 't3', passed: true, timeout: false },
      ],
    });
  });

  it('fails the attempt when a hidden test fails, without telling its values', () => {
    const result = buildRunResult(TESTS, {
      outcomes: [
        { ok: true, value: 6 },
        { ok: true, value: 0 },
        { ok: true, value: 4 },
      ],
    });

    expect(result.status).toBe('tests_failed');
    expect(result.results[2]).toEqual({ testId: 't3', passed: false, timeout: false });
  });

  it('reports the error of a visible test instead of a value, and hides that of a hidden one', () => {
    const result = buildRunResult(TESTS, {
      outcomes: [
        { ok: false, error: 'TypeError: x' },
        { ok: true, value: undefined },
        { ok: false, error: 'TypeError: y' },
      ],
    });

    expect(result.results).toEqual([
      {
        testId: 't1',
        passed: false,
        timeout: false,
        input: [[1, 2, 3]],
        expected: 6,
        error: 'TypeError: x',
      },
      { testId: 't2', passed: false, timeout: false, input: [[]], expected: 0, actual: undefined },
      { testId: 't3', passed: false, timeout: false },
    ]);
  });

  it('keeps the line of the error of a visible test, and never that of a hidden one', () => {
    const result = buildRunResult(TESTS, {
      outcomes: [
        { ok: false, error: "ReferenceError: 'total' is not defined", line: 3 },
        { ok: true, value: 0 },
        { ok: false, error: "ReferenceError: 'total' is not defined", line: 3 },
      ],
    });

    expect(result.results[0]).toMatchObject({ error: expect.any(String), line: 3 });
    expect(result.results[2]).toEqual({ testId: 't3', passed: false, timeout: false });
  });

  it('marks the tests without an outcome as timed out', () => {
    const result = buildRunResult(TESTS, { outcomes: [{ ok: true, value: 6 }] });

    expect(result.status).toBe('tests_failed');
    expect(result.results.map((r: RunResult['results'][number]) => [r.passed, r.timeout])).toEqual([
      [true, false],
      [false, true],
      [false, true],
    ]);
    expect(result.results[1]).toEqual({
      testId: 't2',
      passed: false,
      timeout: true,
      input: [[]],
      expected: 0,
    });
  });

  it('fails every test, without details, when the code does not load', () => {
    const loadError = { kind: 'missing_function' } as const;

    expect(buildRunResult(TESTS, { outcomes: [], loadError })).toEqual({
      status: 'tests_failed',
      results: [
        { testId: 't1', passed: false, timeout: false },
        { testId: 't2', passed: false, timeout: false },
        { testId: 't3', passed: false, timeout: false },
      ],
      loadError,
    });
  });

  it('gives the details of the hidden tests too to the teacher who checks a solution', () => {
    const result = buildRunResult(
      TESTS,
      {
        outcomes: [
          { ok: true, value: 6 },
          { ok: true, value: 0 },
          { ok: false, error: 'boom' },
        ],
      },
      { revealHidden: true },
    );

    expect(result.results[2]).toEqual({
      testId: 't3',
      passed: false,
      timeout: false,
      input: [[7, -3, 1]],
      expected: 5,
      error: 'boom',
    });
  });

  it('never passes an exercise without tests', () => {
    expect(buildRunResult([], { outcomes: [] }).status).toBe('tests_failed');
  });
});

describe('buildRunResult with what the code wrote', () => {
  const line = (text: string) => ({ lines: [text], truncated: false });

  it('gives each visible test its logs, even when it timed out, and never a hidden one', () => {
    const result = buildRunResult(TESTS, {
      outcomes: [{ ok: true, value: 6 }, undefined, { ok: true, value: 5 }],
      logs: [line('uno'), line('dos'), line('tres')],
    });

    expect(result.results.map((test) => test.logs)).toEqual([line('uno'), line('dos'), undefined]);
    expect(result.results[2]).toEqual({ testId: 't3', passed: true, timeout: false });
  });

  it('gives the logs of the hidden tests to the teacher who checks a solution', () => {
    const result = buildRunResult(
      TESTS,
      { outcomes: [], logs: [undefined, undefined, line('oculta')] },
      { revealHidden: true },
    );

    expect(result.results[2].logs).toEqual(line('oculta'));
    expect('logs' in result.results[0]).toBe(false);
  });

  it('keeps what loading wrote, also when the code then did not load', () => {
    const loadLogs = line('cargado');
    const loadError = { kind: 'missing_function' } as const;

    expect(buildRunResult(TESTS, { outcomes: [], loadLogs }).loadLogs).toEqual(loadLogs);
    expect(buildRunResult(TESTS, { outcomes: [], loadLogs, loadError }).loadLogs).toEqual(loadLogs);
    expect('loadLogs' in buildRunResult(TESTS, { outcomes: [] })).toBe(false);
  });
});

describe('appendLog', () => {
  it('adds each line in order', () => {
    expect(appendLog(appendLog(undefined, 'a'), 'b')).toEqual({
      lines: ['a', 'b'],
      truncated: false,
    });
  });

  it('cuts a long line and ends it in an ellipsis', () => {
    const long = 'x'.repeat(MAX_LOG_LINE_CHARS + 50);

    expect(appendLog(undefined, long).lines).toEqual([`${'x'.repeat(MAX_LOG_LINE_CHARS)}…`]);
    expect(appendLog(undefined, 'x'.repeat(MAX_LOG_LINE_CHARS)).lines[0]).toHaveLength(
      MAX_LOG_LINE_CHARS,
    );
  });

  it('only marks the lines past the limit', () => {
    let logs = appendLog(undefined, '0');
    for (let index = 1; index < MAX_LOG_LINES + 5; index++) logs = appendLog(logs, String(index));

    expect(logs.lines).toHaveLength(MAX_LOG_LINES);
    expect(logs.lines.at(-1)).toBe(String(MAX_LOG_LINES - 1));
    expect(logs.truncated).toBe(true);
  });
});

describe('formatLog', () => {
  it('writes texts as they are and joins the arguments with a space', () => {
    expect(formatLog(['suma', 3, true, null, undefined])).toBe('suma 3 true null undefined');
    expect(formatLog([])).toBe('');
  });

  it('writes the numbers JSON would hide as the browser does', () => {
    expect(formatLog([Number.NaN, -Infinity, -0, 10n])).toBe('NaN -Infinity -0 10n');
  });

  it('writes arrays and objects as in code, with the texts inside in quotes', () => {
    expect(formatLog([[1, 'a', [undefined]], { a: 1, 'b c': 'x', ñu: [] }])).toBe(
      '[1, "a", [undefined]] { a: 1, "b c": "x", ñu: [] }',
    );
    expect(formatLog([{}])).toBe('{}');
  });

  it('folds what is too deep, and a value inside itself', () => {
    const loop: Record<string, unknown> = { name: 'loop' };
    loop['self'] = loop;

    expect(formatLog([[[[1]]], { a: { b: { c: 1 } } }])).toBe(
      '[[[Array(1)]]] { a: { b: [Object] } }',
    );
    expect(formatLog([loop])).toBe('{ name: "loop", self: [Circular] }');
  });

  it('writes functions, symbols, dates, errors, maps and sets by what they are', () => {
    function total() {
      return 0;
    }

    expect(formatLog([total, () => 0, Symbol('s')])).toBe(
      '[Function: total] [Function: anonymous] Symbol(s)',
    );
    expect(formatLog([new Date('2026-12-05T10:00:00.000Z'), new Date(Number.NaN)])).toBe(
      '2026-12-05T10:00:00.000Z Invalid Date',
    );
    expect(formatLog([new RangeError('no')])).toBe('RangeError: no');
    expect(formatLog([new Map([['a', 1]]), new Set([1, 2]), new Map(), new Set()])).toBe(
      'Map(1) { "a" => 1 } Set(2) { 1, 2 } Map(0) {} Set(0) {}',
    );
  });
});

describe('runEventDetail', () => {
  it('counts the tests that passed and names those that failed, timed out or threw', () => {
    const result = buildRunResult(TESTS, {
      outcomes: [
        { ok: true, value: 6 },
        { ok: false, error: 'x' },
      ],
    });

    expect(runEventDetail(result)).toEqual({ passed: 1, failed: 2, failedTestIds: ['t2', 't3'] });
  });
});

describe('outputsEqual', () => {
  it('compares as JSON', () => {
    expect(outputsEqual(6, 6)).toBe(true);
    expect(outputsEqual([1, 2], [1, 2])).toBe(true);
    expect(outputsEqual('6', 6)).toBe(false);
    expect(outputsEqual([1, 2], [2, 1])).toBe(false);
    expect(outputsEqual(-0, 0)).toBe(true);
  });

  it('ignores the order of the keys of an object', () => {
    expect(outputsEqual({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 })).toBe(true);
    expect(outputsEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });

  it('never takes undefined, NaN or Infinity for null', () => {
    expect(outputsEqual(undefined, null)).toBe(false);
    expect(outputsEqual(Number.NaN, null)).toBe(false);
    expect(outputsEqual(Infinity, null)).toBe(false);
    expect(outputsEqual([undefined], [null])).toBe(false);
    expect(outputsEqual(Number.NaN, Number.NaN)).toBe(true);
  });

  it('never mistakes those values for strings with the same text', () => {
    expect(outputsEqual(Number.NaN, 'NaN')).toBe(false);
    expect(outputsEqual(undefined, 'undefined')).toBe(false);
  });
});

/** The value after travelling as JSON, as the answer of the Edge Function does. */
function travel(value: unknown): unknown {
  return decodeRunValue(JSON.parse(JSON.stringify(encodeRunValue(value))));
}

describe('encodeRunValue and decodeRunValue', () => {
  it('keep the values JSON has', () => {
    for (const value of [6, -2.5, 'a', '', true, null, [1, [2, 'b']], { a: 1, b: { c: [] } }]) {
      expect(travel(value)).toEqual(value);
    }
  });

  it('keep the values JSON would lose, also inside arrays and objects', () => {
    expect(travel(undefined)).toBeUndefined();
    expect(travel(Number.NaN)).toBeNaN();
    expect(travel(Infinity)).toBe(Infinity);
    expect(travel(-Infinity)).toBe(-Infinity);
    expect(travel([undefined, Number.NaN])).toEqual([undefined, Number.NaN]);
    expect(travel({ a: undefined, b: -Infinity })).toEqual({ a: undefined, b: -Infinity });
  });

  it('never takes an object of the student for a tag', () => {
    const lookalikes = [{ t: 'undefined' }, { t: 'number', v: 'NaN' }, { t: 'object', v: {} }];

    for (const value of lookalikes) expect(travel(value)).toEqual(value);
  });

  it('keep a key called __proto__ as a key, without changing the prototype', () => {
    const value = JSON.parse('{"__proto__": {"polluted": true}}') as object;
    const decoded = travel(value) as object;

    expect(Object.getPrototypeOf(decoded)).toBe(Object.prototype);
    expect(Object.keys(decoded)).toEqual(['__proto__']);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });
});

describe('encodeRunResult and decodeRunResult', () => {
  it('carry the obtained values of a run and leave the rest as it is', () => {
    const result = buildRunResult(TESTS, {
      outcomes: [{ ok: true, value: Number.NaN }, { ok: true, value: undefined }, undefined],
    });

    const decoded = decodeRunResult(JSON.parse(JSON.stringify(encodeRunResult(result))));

    expect(decoded).toEqual(result);
    expect('actual' in decoded.results[1]).toBe(true);
    expect('actual' in decoded.results[2]).toBe(false);
  });

  it('keep the load error', () => {
    const result = buildRunResult(TESTS, { outcomes: [], loadError: { kind: 'missing_function' } });

    expect(decodeRunResult(encodeRunResult(result))).toEqual(result);
  });
});

describe('solutionCheckOf', () => {
  const check = {
    code: 'function sum(v) {}',
    functionName: 'sum',
    tests: [{ input: [[1, 2]], expectedOutput: 3, isHidden: false }],
  };

  it('takes a check of the form as it is', () => {
    expect(solutionCheckOf(check)).toEqual(check);
    expect(
      solutionCheckOf({ ...check, tests: [{ ...check.tests[0], expectedOutput: null }] }),
    ).not.toBeNull();
  });

  it('turns down whatever is not one', () => {
    const invalid: unknown[] = [
      null,
      [],
      'check',
      { ...check, code: 3 },
      { ...check, functionName: undefined },
      { ...check, functionName: ' ' },
      { ...check, functionName: 'f'.repeat(101) },
      { ...check, functionName: 'sum; while (true) {}' },
      { ...check, tests: 'tests' },
      { ...check, tests: [] },
      { ...check, tests: Array.from({ length: MAX_CHECK_TESTS + 1 }, () => check.tests[0]) },
      { ...check, tests: [null] },
      { ...check, tests: [{ ...check.tests[0], input: 'x' }] },
      { ...check, tests: [{ ...check.tests[0], isHidden: 'no' }] },
      { ...check, tests: [{ input: [], isHidden: false }] },
    ];

    for (const body of invalid) expect(solutionCheckOf(body)).toBeNull();
  });

  it('names each test by its place in the form', () => {
    const tests = checkRunTests({ ...check, tests: [check.tests[0], check.tests[0]] });

    expect(tests.map((test) => test.id)).toEqual(['test-1', 'test-2']);
  });
});
