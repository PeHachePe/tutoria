/**
 * What a run is and gives, shared by the mock runner and the Edge Function `execute` (2.3, D-042):
 * both run the tests in a sandbox that never sees the expected values, and then compare and build
 * the result here. The Edge Function imports this file as it is, so it must not import anything:
 * the Edge Runtime resolves every import, also those of types, and only with their extension.
 */

/** The status a run leaves: only the server, or the mock service, sets it (2.4). */
export type RunStatus = 'tests_failed' | 'passed';

/** Result of one test after a run. */
export interface TestResult {
  readonly testId: string;
  readonly passed: boolean;
  /** Did not end within its time, or never started because the run ran out of time (D-030). */
  readonly timeout: boolean;
  /** Runtime error message, if any. */
  readonly error?: string;
  /** Line of the student's code where that error was thrown, when the engine says it. */
  readonly line?: number;
  /** Input, expected and actual values: visible tests only. */
  readonly input?: readonly unknown[];
  readonly expected?: unknown;
  /** Keeps `undefined`, `NaN` and `±Infinity` (D-030). */
  readonly actual?: unknown;
  /** What the test wrote with `console.log` and its kin, if anything: visible tests only. */
  readonly logs?: ConsoleLogs;
}

/**
 * Why the code could not run any test: it does not load (a syntax error, or an error in the code
 * outside the function), or it loads without the function the exercise asks for. The screen shows
 * it once, instead of the same failure in every test.
 */
export interface RunLoadError {
  readonly kind: 'invalid_code' | 'missing_function';
  /** Message of the JavaScript error, for `invalid_code`. */
  readonly message?: string;
  /** Line of the student's code where it failed, when the engine says it. */
  readonly line?: number;
}

/** Result of running every test of an attempt. */
export interface RunResult {
  readonly status: RunStatus;
  /** One per test, in their order; with a load error, all failed and without details. */
  readonly results: readonly TestResult[];
  readonly loadError?: RunLoadError;
  /** What loading the code wrote with `console`, if anything: the calls left at the top to try it. */
  readonly loadLogs?: ConsoleLogs;
}

/** What the sandbox needs to know of a test, and of the exercise (`Test` fits it). */
export interface RunTest {
  readonly id: string;
  /** List of arguments. */
  readonly input: readonly unknown[];
  readonly expectedOutput: unknown;
  readonly isHidden: boolean;
}

/**
 * What goes into the sandbox: the student's code and the inputs of the tests, never the expected
 * values, which stay outside to compare (2.5).
 */
export interface RunRequest {
  readonly code: string;
  readonly functionName: string;
  /** The arguments of each test, in order. */
  readonly inputs: readonly (readonly unknown[])[];
}

/** What one test obtained: the returned value, or the message of the error it threw. */
export type TestOutcome =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly error: string; readonly line?: number };

/** What comes out of the sandbox: an outcome per test that ended in time, or why none ran. */
export interface RunOutcome {
  /** By test position; missing for each test that did not end in time. */
  readonly outcomes: readonly (TestOutcome | undefined)[];
  readonly loadError?: RunLoadError;
  /**
   * What each test wrote with `console`, by test position; missing for a test that wrote nothing.
   * A test that runs out of time keeps what it wrote: an endless loop shows how it went.
   */
  readonly logs?: readonly (ConsoleLogs | undefined)[];
  /** What loading the code wrote with `console`, also when it then fails to load. */
  readonly loadLogs?: ConsoleLogs;
}

// What the student's code writes with `console` (7.4h1) -------------------------------------------

/** Lines kept of each test, and of loading the code: enough to follow a few turns of a loop. */
export const MAX_LOG_LINES = 20;

/** Characters kept of each line; a longer one ends in «…». */
export const MAX_LOG_LINE_CHARS = 200;

/**
 * What a test, or loading the code, wrote with `console.log`, `info`, `warn`, `error` or `debug`,
 * one line per call, in order.
 */
export interface ConsoleLogs {
  readonly lines: readonly string[];
  /** It wrote more than `MAX_LOG_LINES` lines: only the first ones are here. */
  readonly truncated: boolean;
}

/** The logs with one more line, cut to `MAX_LOG_LINE_CHARS`; past `MAX_LOG_LINES`, only marked. */
export function appendLog(logs: ConsoleLogs | undefined, line: string): ConsoleLogs {
  const lines = logs?.lines ?? [];
  if (lines.length >= MAX_LOG_LINES) return { lines, truncated: true };
  const cut = line.length > MAX_LOG_LINE_CHARS ? `${line.slice(0, MAX_LOG_LINE_CHARS)}…` : line;
  return { lines: [...lines, cut], truncated: false };
}

/**
 * The line `console.log(...args)` writes, close enough to the browser console for a beginner: a
 * text as it is, the rest as written in code (`[1, 2]`, `{ a: 1, b: "x" }`), keeping `undefined`
 * and `NaN`, which JSON would hide. Self-contained, using nothing from outside: the sandbox of the
 * server runs its source (`toString()`) inside QuickJS, and the mock runner calls it in the Worker.
 */
export function formatLog(args: readonly unknown[]): string {
  // Deeper than this, a value is only its kind, as the browser console folds it
  const maxDepth = 2;
  const identifier = /^[\p{L}_$][\p{L}\p{N}_$]*$/u;
  const ancestors: unknown[] = [];
  const show = (value: unknown, depth: number, nested: boolean): string => {
    if (typeof value === 'string') return nested ? JSON.stringify(value) : value;
    if (typeof value === 'bigint') return `${value}n`;
    if (typeof value === 'function') return `[Function: ${value.name || 'anonymous'}]`;
    if (Object.is(value, -0)) return '-0';
    if (typeof value !== 'object' || value === null) return String(value);
    if (ancestors.includes(value)) return '[Circular]';
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
    }
    if (value instanceof Error) return `${value.name}: ${value.message}`;
    let kind = 'Object';
    if (Array.isArray(value)) kind = `Array(${value.length})`;
    else if (value instanceof Map) kind = `Map(${value.size})`;
    else if (value instanceof Set) kind = `Set(${value.size})`;
    if (depth >= maxDepth) return `[${kind}]`;
    ancestors.push(value);
    const inner = (item: unknown) => show(item, depth + 1, true);
    let text: string;
    if (Array.isArray(value)) {
      text = `[${Array.from(value, inner).join(', ')}]`;
    } else if (value instanceof Map) {
      const entries = Array.from(value, ([key, item]) => `${inner(key)} => ${inner(item)}`);
      text = entries.length === 0 ? `${kind} {}` : `${kind} { ${entries.join(', ')} }`;
    } else if (value instanceof Set) {
      const items = Array.from(value, inner);
      text = items.length === 0 ? `${kind} {}` : `${kind} { ${items.join(', ')} }`;
    } else {
      const fields = Object.entries(value).map(
        ([key, item]) => `${identifier.test(key) ? key : JSON.stringify(key)}: ${inner(item)}`,
      );
      text = fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
    }
    ancestors.pop();
    return text;
  };
  return args.map((arg) => show(arg, 0, false)).join(' ');
}

/** How a result is built. */
export interface RunResultOptions {
  /**
   * The details of the hidden tests too: for the teacher who wrote them, checking their solution
   * (4.3c). A student never gets them.
   */
  readonly revealHidden?: boolean;
}

/**
 * The result of a run, compared outside the student's code (2.5): visible tests carry their input,
 * the expected value and what the code returned or the error it threw; hidden ones, only whether
 * they passed. The attempt passes only if every test passes.
 */
export function buildRunResult(
  tests: readonly RunTest[],
  outcome: RunOutcome,
  { revealHidden = false }: RunResultOptions = {},
): RunResult {
  const { loadError, loadLogs } = outcome;
  const logged = loadLogs ? { loadLogs } : {};
  if (loadError) {
    return {
      status: 'tests_failed',
      results: tests.map((test) => ({ testId: test.id, passed: false, timeout: false })),
      loadError,
      ...logged,
    };
  }
  const results = tests.map((test, index) =>
    testResult(test, outcome.outcomes.at(index), outcome.logs?.at(index), revealHidden),
  );
  const passed = results.length > 0 && results.every((result) => result.passed);
  return { status: passed ? 'passed' : 'tests_failed', results, ...logged };
}

function testResult(
  test: RunTest,
  outcome: TestOutcome | undefined,
  logs: ConsoleLogs | undefined,
  revealHidden: boolean,
): TestResult {
  const result = {
    testId: test.id,
    passed: outcome?.ok === true && outputsEqual(outcome.value, test.expectedOutput),
    timeout: outcome === undefined,
  };
  // A hidden test's logs stay hidden too: `console.log(n)` would show its input
  if (test.isHidden && !revealHidden) return result;
  const details = {
    ...result,
    input: test.input,
    expected: test.expectedOutput,
    ...(logs ? { logs } : {}),
  };
  if (!outcome) return details;
  if (outcome.ok) return { ...details, actual: outcome.value };
  const { error, line } = outcome;
  return line === undefined ? { ...details, error } : { ...details, error, line };
}

// The teacher's check of a solution (4.3c, D-059) ---------------------------------------------------

/** A test of the form, as the teacher wrote it: it has no id until the exercise is saved. */
export interface CheckTest {
  readonly input: readonly unknown[];
  readonly expectedOutput: unknown;
  readonly isHidden: boolean;
}

/**
 * The teacher's solution and the tests of the form as they are now, saved or not: what `execute`
 * runs without an attempt. Nothing of it is kept, so the solution never reaches a student or the
 * tutor.
 */
export interface SolutionCheck {
  readonly code: string;
  readonly functionName: string;
  readonly tests: readonly CheckTest[];
}

/** Far more tests than an exercise needs: a larger check is not a check. */
export const MAX_CHECK_TESTS = 50;

/** Longer than any name of a function. */
const MAX_FUNCTION_NAME_LENGTH = 100;

/** A plain identifier in ASCII, as `isIdentifier()` asks of the form (this file imports nothing). */
const FUNCTION_NAME = /^[A-Za-z_$][\w$]*$/;

/**
 * Whether `name` can be the function a sandbox calls: an identifier, as the table asks of a saved
 * exercise. Whoever calls the Edge Functions may send anything as the name of one not saved yet.
 */
export function isFunctionName(name: string): boolean {
  return name.length <= MAX_FUNCTION_NAME_LENGTH && FUNCTION_NAME.test(name);
}

/** The id of the test in `position` of the form (from 0), so each result names its test. */
export function checkTestId(position: number): string {
  return `test-${position + 1}`;
}

/** The tests of a check as a run takes them. */
export function checkRunTests(check: SolutionCheck): RunTest[] {
  return check.tests.map((test, position) => ({ ...test, id: checkTestId(position) }));
}

/** The check in a body, or `null` if it is not one: whoever calls may send anything. */
export function solutionCheckOf(body: unknown): SolutionCheck | null {
  if (!isRecord(body)) return null;
  const { code, functionName, tests } = body as Partial<Record<keyof SolutionCheck, unknown>>;
  if (typeof code !== 'string' || typeof functionName !== 'string') return null;
  if (!isFunctionName(functionName)) return null;
  if (!Array.isArray(tests) || tests.length === 0 || tests.length > MAX_CHECK_TESTS) return null;
  const checked = tests.map(checkTestOf);
  return checked.every((test) => test !== null) ? { code, functionName, tests: checked } : null;
}

function checkTestOf(test: unknown): CheckTest | null {
  if (!isRecord(test)) return null;
  const { input, expectedOutput, isHidden } = test as Partial<Record<keyof CheckTest, unknown>>;
  if (!Array.isArray(input) || typeof isHidden !== 'boolean') return null;
  // A test of the form always has its expected value, as JSON: `null` at least
  if (expectedOutput === undefined) return null;
  return { input, expectedOutput, isHidden };
}

function isRecord(value: unknown): value is object {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The `detail` of the `run` event (2.8): how many tests passed and failed, and which failed. */
export function runEventDetail(result: RunResult): {
  readonly passed: number;
  readonly failed: number;
  readonly failedTestIds: readonly string[];
} {
  const failedTestIds = result.results.filter((test) => !test.passed).map((test) => test.testId);
  return {
    passed: result.results.length - failedTestIds.length,
    failed: failedTestIds.length,
    failedTestIds,
  };
}

/**
 * Whether the obtained value is the expected one, compared as JSON (2.5) without minding the order
 * of the keys of an object. `undefined`, `NaN` and `±Infinity` are only equal to themselves.
 */
export function outputsEqual(actual: unknown, expected: unknown): boolean {
  return canonical(actual) === canonical(expected);
}

/** JSON with sorted keys, where the values JSON lacks are written bare, so no string can match them. */
function canonical(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

// How an obtained value travels as JSON ------------------------------------------------------------

/**
 * An obtained value written as JSON without losing `undefined`, `NaN` or `±Infinity`: arrays and
 * the values JSON has stay as they are, and everything else is an object with its tag `t`, also
 * the objects themselves, so no object of the student can pass for a tag.
 */
export type EncodedValue =
  | null
  | boolean
  | number
  | string
  | readonly EncodedValue[]
  | { readonly t: 'undefined' }
  | { readonly t: 'number'; readonly v: 'NaN' | 'Infinity' | '-Infinity' }
  | { readonly t: 'object'; readonly v: Readonly<Record<string, EncodedValue>> };

/** The value as it travels; it must already be one a test can obtain (`normalizeOutput()`). */
export function encodeRunValue(value: unknown): EncodedValue {
  if (value === undefined) return { t: 'undefined' };
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return { t: 'number', v: String(value) as 'NaN' | 'Infinity' | '-Infinity' };
  }
  if (Array.isArray(value)) return value.map(encodeRunValue);
  if (typeof value === 'object' && value !== null) {
    return { t: 'object', v: mapValues(value, encodeRunValue) };
  }
  return value as EncodedValue;
}

export function decodeRunValue(encoded: EncodedValue): unknown {
  if (Array.isArray(encoded)) return encoded.map(decodeRunValue);
  if (typeof encoded !== 'object' || encoded === null) return encoded;
  const tagged = encoded as Exclude<EncodedValue, readonly EncodedValue[]> & object;
  switch (tagged.t) {
    case 'undefined':
      return undefined;
    case 'number':
      return Number(tagged.v);
    case 'object':
      return mapValues(tagged.v, decodeRunValue);
  }
}

/** `Object.fromEntries()` defines each key, so not even `__proto__` changes the prototype. */
function mapValues<In, Out>(object: object, map: (value: In) => Out): Record<string, Out> {
  return Object.fromEntries(Object.entries(object).map(([key, item]) => [key, map(item as In)]));
}

/** A result of a test as it travels: the obtained value, encoded. */
export type EncodedTestResult = Omit<TestResult, 'actual'> & { readonly actual?: EncodedValue };

/** The answer of the Edge Function `execute`. */
export type EncodedRunResult = Omit<RunResult, 'results'> & {
  readonly results: readonly EncodedTestResult[];
};

export function encodeRunResult(result: RunResult): EncodedRunResult {
  return {
    ...result,
    results: result.results.map((test) => {
      const { actual, ...rest } = test;
      // `in`, because a test that obtained `undefined` has the key with that value
      return 'actual' in test ? { ...rest, actual: encodeRunValue(actual) } : rest;
    }),
  };
}

export function decodeRunResult(encoded: EncodedRunResult): RunResult {
  return {
    ...encoded,
    results: encoded.results.map(({ actual, ...test }) =>
      actual === undefined ? test : { ...test, actual: decodeRunValue(actual) },
    ),
  };
}
