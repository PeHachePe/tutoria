import {
  formatLog,
  MAX_LOG_LINE_CHARS,
  MAX_LOG_LINES,
  type RunLoadError,
  type RunRequest,
  type TestOutcome,
} from '../../code-runner/run-result';
import { normalizeOutput } from './output-value';
import type { RunMessage } from './run-protocol';

type Loaded = { readonly fn: (...args: unknown[]) => unknown } | { readonly error: RunLoadError };

/** Name of the student's code in the stack of an error, as the real runner calls it. */
const SOURCE_NAME = 'solution.js';
const SOURCE_LINE = /solution\.js:(\d+)/;

/** Lines `new Function` writes before its body (`function anonymous(\n) {`). */
const FUNCTION_HEADER_LINES = 2;

/**
 * Runs the tests of a run inside the Worker (4.3): loads the student's code, looks the function up
 * by its name and calls it with each input, reporting each outcome as soon as it is there. It does
 * not compare: the expected values never reach the Worker.
 */
export function runJob(request: RunRequest, post: (message: RunMessage) => void): void {
  post({ type: 'started' });
  // The test that is running, or none while the code loads, and how many lines each one wrote
  let test: number | undefined;
  const written = new Map<number | undefined, number>();
  const write = (...args: unknown[]) => {
    const count = (written.get(test) ?? 0) + 1;
    written.set(test, count);
    if (count > MAX_LOG_LINES + 1) return;
    let line: string;
    try {
      line = formatLog(args);
    } catch (error) {
      line = describeError(error);
    }
    const cut = line.slice(0, MAX_LOG_LINE_CHARS + 1);
    post(test === undefined ? { type: 'log', line: cut } : { type: 'log', test, line: cut });
  };
  const console = { log: write, info: write, warn: write, error: write, debug: write };
  const loaded = loadFunction(request.code, request.functionName, console);
  if ('error' in loaded) {
    post({ type: 'load_error', error: loaded.error });
    return;
  }
  post({ type: 'loaded' });
  request.inputs.forEach((input, index) => {
    test = index;
    post({ type: 'result', index, outcome: callFunction(loaded.fn, input) });
  });
  post({ type: 'done' });
}

function loadFunction(code: string, functionName: string, console: object): Loaded {
  let found: unknown;
  try {
    // Mock data only: the student's own code, in their own browser and in a Worker the page ends
    // when it runs out of time. The line break keeps a final line comment from swallowing the lookup. The real
    // runner sends it to an isolated sandbox (2.3). Its `console` is a parameter, which hides the
    // global one without changing it: in the tests and the explorer this runs in the page itself.
    found = new Function(
      'console',
      `${code}\n;return typeof ${functionName} === 'function' ? ${functionName} : undefined;\n//# sourceURL=${SOURCE_NAME}`,
    )(console);
  } catch (error) {
    const message = describeError(error);
    const line = lineOf(error);
    return {
      error:
        line === undefined
          ? { kind: 'invalid_code', message }
          : { kind: 'invalid_code', message, line },
    };
  }
  return typeof found === 'function'
    ? { fn: found as (...args: unknown[]) => unknown }
    : { error: { kind: 'missing_function' } };
}

function callFunction(fn: (...args: unknown[]) => unknown, input: readonly unknown[]): TestOutcome {
  try {
    // Each test gets its own copy: the function may change its arguments.
    return { ok: true, value: normalizeOutput(fn(...structuredClone(input))) };
  } catch (error) {
    const line = lineOf(error);
    return line === undefined
      ? { ok: false, error: describeError(error) }
      : { ok: false, error: describeError(error), line };
  }
}

/**
 * The line of the student's code where the error was thrown, from its stack (`solution.js:5`), as
 * the real runner takes it (2.4). V8 gives no line for a syntax error in `new Function`: the page
 * takes it from the parser of Prettier (MockCodeRunnerService, 7.4n4).
 */
function lineOf(error: unknown): number | undefined {
  const found = error instanceof Error ? SOURCE_LINE.exec(String(error.stack)) : null;
  const line = found ? Number(found[1]) - FUNCTION_HEADER_LINES : 0;
  return line > 0 ? line : undefined;
}

/** `RangeError: …`, as the browser console shows it; anything else thrown, as text. */
function describeError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
