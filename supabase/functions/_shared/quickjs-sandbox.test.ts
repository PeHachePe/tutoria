import { assert, assertEquals, assertRejects } from '@std/assert';

import {
  MAX_LOG_LINE_CHARS,
  MAX_LOG_LINES,
  type RunRequest,
} from '../../../src/app/data/code-runner/run-result.ts';
import { DEFAULT_LIMITS, QuickJsSandbox } from './quickjs-sandbox.ts';

/** Shorter limits, so the tests that run out of time take little. */
const sandbox = new QuickJsSandbox({ ...DEFAULT_LIMITS, testTimeMs: 50, runTimeMs: 200 });

/** Exercise 3 of the seed: `sum` of a numbers. */
const SUM_INPUTS = [[[1, 2, 3]], [[5]], [[]], [[-2, 2, 10]], [[7, -3, 1]]];

function run(code: string, inputs: unknown[][] = SUM_INPUTS, functionName = 'sum') {
  const request: RunRequest = { code, functionName, inputs };
  return sandbox.run(request);
}

Deno.test('a correct solution returns the value of every test', async () => {
  const outcome = await run(`function sum(numbers) {
    let total = 0;
    for (const n of numbers) total += n;
    return total;
  }`);

  assertEquals(outcome, {
    outcomes: [6, 5, 0, 10, 5].map((value) => ({ ok: true as const, value })),
  });
});

Deno.test('the function may be declared with const or as an arrow', async () => {
  const outcome = await run('const sum = (v) => v.reduce((a, b) => a + b, 0);', [[[1, 2]]]);

  assertEquals(outcome.outcomes, [{ ok: true, value: 3 }]);
});

Deno.test('a syntax error is invalid code, with the message of the error', async () => {
  const outcome = await run('function sum(numbers) { return numbers.length');

  assertEquals(outcome.outcomes, []);
  assertEquals(outcome.loadError?.kind, 'invalid_code');
  assert(outcome.loadError?.message?.startsWith('SyntaxError: '));
});

Deno.test('a syntax error says the line where it is', async () => {
  const outcome = await run(
    ['function sum(v) {', '  let total = 0', '  for (let i = 0; i < v.length i++) {}', '}'].join(
      '\n',
    ),
  );

  assertEquals(outcome.loadError, {
    kind: 'invalid_code',
    message: "SyntaxError: expecting ';'",
    line: 3,
  });
});

Deno.test('an error outside the function is invalid code too', async () => {
  const outcome = await run('throw new TypeError("Mal"); function sum() {}');

  assertEquals(outcome.loadError, { kind: 'invalid_code', message: 'TypeError: Mal', line: 1 });
});

Deno.test(
  'code without the function, or with something else under its name, misses it',
  async () => {
    assertEquals((await run('function addUp() {}')).loadError, { kind: 'missing_function' });
    assertEquals((await run('const sum = 3;')).loadError, { kind: 'missing_function' });
  },
);

Deno.test('an exception in a test is its error, and the other tests still run', async () => {
  const outcome = await run(
    'function sum(v) { if (v.length === 0) throw new RangeError("Vacío"); return v[0]; }',
  );

  assertEquals(outcome.outcomes[2], { ok: false, error: 'RangeError: Vacío', line: 1 });
  assertEquals(outcome.outcomes[3], { ok: true, value: -2 });
});

Deno.test('an error in a test says the line of the code where it was thrown', async () => {
  const outcome = await run(
    [
      'function sum(v) {',
      '  for (let i = 0; i < v.length; i++) {',
      '    total += v[i];',
      '  }',
      '}',
    ].join('\n'),
    [[[1]]],
  );

  assertEquals(outcome.outcomes, [
    { ok: false, error: "ReferenceError: 'total' is not defined", line: 3 },
  ]);
});

Deno.test('anything thrown that is not an error is its text', async () => {
  const outcome = await run('function sum() { throw 42; }', [[[]]]);

  assertEquals(outcome.outcomes, [{ ok: false, error: '42' }]);
});

Deno.test('an endless loop in a test times it out, and the next tests still run', async () => {
  const outcome = await run('function sum(v) { while (v.length === 1) {} return v.length; }');

  assertEquals(outcome.outcomes, [
    { ok: true, value: 3 },
    undefined,
    { ok: true, value: 0 },
    { ok: true, value: 3 },
    { ok: true, value: 3 },
  ]);
});

Deno.test('a regular expression that never ends times its test out too', async () => {
  // The engine checks the clock inside its regular expressions since 0.32.0: before, this one
  // took the whole CPU time of the function, and the worker with it (D-063)
  const outcome = await run(
    "function sum(v) { return v.length === 1 ? /^(a+)+$/.test('a'.repeat(40) + 'b') : v.length; }",
  );

  assertEquals(outcome.outcomes, [
    { ok: true, value: 3 },
    undefined,
    { ok: true, value: 0 },
    { ok: true, value: 3 },
    { ok: true, value: 3 },
  ]);
});

Deno.test('when the run runs out of time, the pending tests time out', async () => {
  const outcome = await run('function sum() { while (true) {} }');

  // 200 ms for the run and 50 for each test: four start, and the fifth never does
  assertEquals(outcome.outcomes.length, 4);
  assert(outcome.outcomes.every((test) => test === undefined));
  assertEquals(outcome.loadError, undefined);
});

Deno.test('an endless loop while loading times out every test', async () => {
  assertEquals(await run('while (true) {} function sum() {}'), { outcomes: [] });
});

Deno.test('an endless recursion overflows the stack as in the browser', async () => {
  const outcome = await run('function sum(v) { return sum(v); }', [[[]]]);

  assertEquals(outcome.outcomes, [
    { ok: false, error: 'RangeError: Maximum call stack size exceeded', line: 1 },
  ]);
});

Deno.test('a memory bomb fails its test without hurting the function', async () => {
  // Arrays, not a string doubled: the engine joins strings without copying them (0.32.0)
  const outcome = await run(
    'function sum() { const all = []; while (true) all.push(new Array(100000).fill(0)); }',
    [[[]]],
  );

  assertEquals(outcome.outcomes, [{ ok: false, error: 'InternalError: out of memory', line: 1 }]);
  assertEquals((await run('const sum = () => 1;', [[[]]])).outcomes, [{ ok: true, value: 1 }]);
});

Deno.test('a value too large to return fails its test', async () => {
  const outcome = await run('function sum() { return "x".repeat(200000); }', [[[]]]);

  assertEquals(outcome.outcomes, [
    { ok: false, error: 'RangeError: The value returned is too large' },
  ]);
});

Deno.test('the values JSON lacks come out as they are', async () => {
  const outcome = await run(
    'function sum(i) { return [undefined, 0 / 0, 1 / 0, -1 / 0, { a: undefined, b: [NaN] }][i]; }',
    [[0], [1], [2], [3], [4]],
  );

  assertEquals(outcome.outcomes, [
    { ok: true, value: undefined },
    { ok: true, value: Number.NaN },
    { ok: true, value: Infinity },
    { ok: true, value: -Infinity },
    { ok: true, value: { b: [Number.NaN] } },
  ]);
});

Deno.test('what JSON cannot carry is normalized as in the mock runner', async () => {
  const outcome = await run(
    `function sum(i) {
      const loop = [];
      loop.push(loop);
      return [() => 1, 10n, new Date(0), { f() {}, k: 1 }, loop][i];
    }`,
    [[0], [1], [2], [3], [4]],
  );

  assertEquals(outcome.outcomes, [
    { ok: true, value: undefined },
    { ok: true, value: '10' },
    { ok: true, value: '1970-01-01T00:00:00.000Z' },
    { ok: true, value: { k: 1 } },
    { ok: false, error: 'TypeError: The value contains itself' },
  ]);
});

Deno.test('a key called __proto__ stays a key of the value', async () => {
  const outcome = await run('const sum = () => JSON.parse(\'{"__proto__": 1}\');', [[[]]]);
  const value = outcome.outcomes[0]?.ok ? (outcome.outcomes[0].value as object) : null;

  assertEquals(Object.keys(value ?? {}), ['__proto__']);
});

Deno.test('each test gets its own copy of the arguments', async () => {
  const outcome = await run('function sum(v) { v.push(1); return v.length; }', [[[]], [[]]]);

  assertEquals(outcome.outcomes, [
    { ok: true, value: 1 },
    { ok: true, value: 1 },
  ]);
});

Deno.test('nothing outside plain JavaScript is reachable', async () => {
  const outcome = await run(
    `function sum() {
      return [typeof fetch, typeof Deno, typeof process, typeof require, typeof setTimeout,
        typeof WebAssembly, typeof importScripts];
    }`,
    [[[]]],
  );

  assertEquals(outcome.outcomes, [{ ok: true, value: Array(7).fill('undefined') }]);
});

Deno.test('nothing passes from one run to the next', async () => {
  await run('globalThis.leftover = 1; const sum = () => 0;', [[[]]]);

  const outcome = await run('const sum = () => typeof leftover;', [[[]]]);

  assertEquals(outcome.outcomes, [{ ok: true, value: 'undefined' }]);
});

Deno.test('tampering with JSON only breaks or fakes its own values', async () => {
  const broken = await run('JSON.stringify = () => "{"; const sum = () => 1;', [[[]]]);
  const faked = await run(
    'JSON.stringify = () => \'{"ok":true,"value":6}\'; const sum = () => 0;',
    [[[1, 2, 3]]],
  );

  assertEquals(broken.outcomes, [
    { ok: false, error: 'Error: The value returned could not be read' },
  ]);
  // The same as returning 6: the sandbox never had the expected value to fake
  assertEquals(faked.outcomes, [{ ok: true, value: 6 }]);
});

Deno.test(
  'what each test writes with console comes out by test, as the browser writes it',
  async () => {
    const outcome = await run(
      `console.log('cargado');
    function sum(v) {
      console.log('suma de', v, v.length);
      if (v.length === 0) console.warn({ vacía: true, total: undefined }, NaN);
      return v.length;
    }`,
      [[[1, 'a']], [[]]],
    );

    assertEquals(outcome.loadLogs, { lines: ['cargado'], truncated: false });
    assertEquals(outcome.logs, [
      { lines: ['suma de [1, "a"] 2'], truncated: false },
      { lines: ['suma de [] 0', '{ vacía: true, total: undefined } NaN'], truncated: false },
    ]);
  },
);

Deno.test(
  'a test that writes nothing has no logs, and a run that writes nothing neither',
  async () => {
    const quiet = await run('const sum = () => 0;', [[[]]]);
    const some = await run('const sum = (v) => { if (v.length) console.info(1); return 0; };', [
      [[]],
      [[1]],
    ]);

    assertEquals(quiet, { outcomes: [{ ok: true, value: 0 }] });
    assertEquals(some.logs, [undefined, { lines: ['1'], truncated: false }]);
  },
);

Deno.test('a test that runs out of time keeps what it wrote', async () => {
  const outcome = await run('function sum() { let i = 0; while (true) console.log(i++); }', [[[]]]);

  assertEquals(outcome.outcomes, [undefined]);
  assertEquals(outcome.logs?.[0]?.lines.slice(0, 3), ['0', '1', '2']);
  assertEquals(outcome.logs?.[0]?.lines.length, MAX_LOG_LINES);
  assertEquals(outcome.logs?.[0]?.truncated, true);
});

Deno.test('what loading writes stays, also when the code then fails to load', async () => {
  const outcome = await run("console.log('antes'); missing();", [[[]]]);

  assertEquals(outcome.loadLogs, { lines: ['antes'], truncated: false });
  assertEquals(outcome.loadError?.kind, 'invalid_code');
});

Deno.test('a long line is cut, and tampering with String cannot make it longer', async () => {
  const long = await run("const sum = () => { console.log('x'.repeat(5000)); return 0; };", [[[]]]);
  const tampered = await run(
    `String.prototype.slice = function () { return 'y'.repeat(5000); };
    globalThis.String = () => 'y'.repeat(5000);
    const sum = () => { console.log('a'); return 0; };`,
    [[[]]],
  );

  assertEquals(long.logs?.[0]?.lines, [`${'x'.repeat(MAX_LOG_LINE_CHARS)}…`]);
  assertEquals(tampered.outcomes, [{ ok: true, value: 0 }]);
  assertEquals(tampered.logs?.[0]?.lines[0]?.length, MAX_LOG_LINE_CHARS + 1);
});

Deno.test('a value that cannot be written writes its error, and the test goes on', async () => {
  const outcome = await run(
    `const sum = () => {
      console.log({ get boom() { throw new RangeError('no'); } });
      return 1;
    };`,
    [[[]]],
  );

  assertEquals(outcome.outcomes, [{ ok: true, value: 1 }]);
  assertEquals(outcome.logs, [{ lines: ['RangeError: no'], truncated: false }]);
});

Deno.test('a function name that is not an identifier is rejected', async () => {
  await assertRejects(() => run('', [], 'suma; fetch()'), Error, 'Not a function name');
});
