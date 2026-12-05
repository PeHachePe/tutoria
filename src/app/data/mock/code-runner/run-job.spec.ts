import type { RunRequest } from '../../code-runner/run-result';
import { MAX_LOG_LINE_CHARS, MAX_LOG_LINES } from '../../code-runner/run-result';
import type { RunMessage } from './run-protocol';
import { runJob } from './run-job';

const SUM =
  'function sum(numbers) {\n  let total = 0;\n  for (const n of numbers) total += n;\n  return total;\n}';

function run(request: Partial<RunRequest> & Pick<RunRequest, 'code'>): RunMessage[] {
  const messages: RunMessage[] = [];
  runJob({ functionName: 'sum', inputs: [[[1, 2, 3]], [[]]], ...request }, (message) =>
    messages.push(message),
  );
  return messages;
}

describe('runJob', () => {
  it('calls the function with each input and reports each value in order', () => {
    expect(run({ code: SUM })).toEqual([
      { type: 'started' },
      { type: 'loaded' },
      { type: 'result', index: 0, outcome: { ok: true, value: 6 } },
      { type: 'result', index: 1, outcome: { ok: true, value: 0 } },
      { type: 'done' },
    ]);
  });

  it('accepts the function written as an arrow function, and code without a final line break', () => {
    const messages = run({ code: 'const sum = (v) => v.length // counts' });

    expect(messages[2]).toEqual({ type: 'result', index: 0, outcome: { ok: true, value: 3 } });
  });

  it('keeps the values JSON would hide', () => {
    const messages = run({
      code: 'function sum(v) { let total; for (const n of v) total += n; return total; }',
    });

    expect(messages.slice(2, 4)).toEqual([
      { type: 'result', index: 0, outcome: { ok: true, value: Number.NaN } },
      { type: 'result', index: 1, outcome: { ok: true, value: undefined } },
    ]);
  });

  it('reports the error of each test without stopping the others', () => {
    const messages = run({
      code: 'function sum(v) { if (v.length === 0) throw new RangeError("vacío"); return 1; }',
    });

    expect(messages.slice(2, 4)).toEqual([
      { type: 'result', index: 0, outcome: { ok: true, value: 1 } },
      { type: 'result', index: 1, outcome: { ok: false, error: 'RangeError: vacío', line: 1 } },
    ]);
  });

  it('says the line of the code where an error was thrown, as the real runner (2.4)', () => {
    const messages = run({
      code: 'function sum(v) {\n  let total = 0;\n  return v.at(0).length;\n}',
      inputs: [[[]]],
    });

    expect(messages[2]).toEqual({
      type: 'result',
      index: 0,
      outcome: {
        ok: false,
        error: "TypeError: Cannot read properties of undefined (reading 'length')",
        line: 3,
      },
    });
  });

  it('reports a thrown value that is not an error as text', () => {
    const messages = run({ code: 'function sum() { throw "no"; }', inputs: [[]] });

    expect(messages[2]).toEqual({ type: 'result', index: 0, outcome: { ok: false, error: 'no' } });
  });

  it('gives each test its own copy of the input, as the function may change it', () => {
    const input = [[1]];
    const messages = run({
      code: 'function sum(v) { v.push(1); return v.length; }',
      inputs: [input, input],
    });

    expect(messages.slice(2, 4).map((m) => m.type === 'result' && m.outcome)).toEqual([
      { ok: true, value: 2 },
      { ok: true, value: 2 },
    ]);
  });

  it('reports code that does not load once, without running the tests', () => {
    expect(run({ code: 'function sum(v) {' })).toEqual([
      { type: 'started' },
      {
        type: 'load_error',
        error: { kind: 'invalid_code', message: expect.stringMatching(/^SyntaxError: /) },
      },
    ]);
    expect(run({ code: 'missing();\nfunction sum() { return 1; }' })[1]).toEqual({
      type: 'load_error',
      error: { kind: 'invalid_code', message: 'ReferenceError: missing is not defined', line: 1 },
    });
  });

  it('reports a missing function, also when the name holds something else', () => {
    const missing = { type: 'load_error', error: { kind: 'missing_function' } };

    expect(run({ code: 'function total(v) { return 0; }' })[1]).toEqual(missing);
    expect(run({ code: 'const sum = 3;' })[1]).toEqual(missing);
  });

  it('posts what the code writes with console, by test, and what loading writes without one', () => {
    const global = vi.spyOn(console, 'log');
    const messages = run({
      code: "console.log('cargado', [1]);\nfunction sum(v) { console.warn('v', v); console.error(v.length); return 0; }",
    });

    expect(messages).toEqual([
      { type: 'started' },
      { type: 'log', line: 'cargado [1]' },
      { type: 'loaded' },
      { type: 'log', test: 0, line: 'v [1, 2, 3]' },
      { type: 'log', test: 0, line: '3' },
      { type: 'result', index: 0, outcome: { ok: true, value: 0 } },
      { type: 'log', test: 1, line: 'v []' },
      { type: 'log', test: 1, line: '0' },
      { type: 'result', index: 1, outcome: { ok: true, value: 0 } },
      { type: 'done' },
    ]);
    // The code gets its own console: the one of the page writes nothing
    expect(global).not.toHaveBeenCalled();
  });

  it('posts one line past the limit of each test, so the page knows there were more', () => {
    const messages = run({
      code: `function sum(v) { for (let i = 0; i < 100; i++) console.log(i); return 0; }`,
    });

    const logs = (test: number) =>
      messages.filter((message) => message.type === 'log' && message.test === test);
    expect(logs(0)).toHaveLength(MAX_LOG_LINES + 1);
    expect(logs(1)).toHaveLength(MAX_LOG_LINES + 1);
  });

  it('cuts a long line, and writes the error of a value that cannot be written', () => {
    const messages = run({
      code: `function sum() {
        console.log('x'.repeat(5000));
        console.info({ get boom() { throw new RangeError('no'); } });
        return 0;
      }`,
      inputs: [[]],
    });

    expect(messages.slice(2, 4)).toEqual([
      { type: 'log', test: 0, line: 'x'.repeat(MAX_LOG_LINE_CHARS + 1) },
      { type: 'log', test: 0, line: 'RangeError: no' },
    ]);
  });
});
