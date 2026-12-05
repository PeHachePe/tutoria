import type { RunLoadError, TestOutcome } from '../../code-runner/run-result';

/**
 * What the Worker sends back to the page, one message at a time: `started` once it begins (the
 * time of the run counts from there, not from downloading the Worker), `loaded` once the code is
 * (the time of the first test counts from there), then a `result` per test as soon as it ends (the
 * time of the next one counts from there, and those that finish before an endless loop keep their
 * result) and `done`; or `load_error`. Along the way, a `log` for each line the code writes with
 * `console` (7.4h1), of the test at `test` (by position among those it got) or, without it, of
 * loading the code; only the first `MAX_LOG_LINES + 1` of each, so a loop that writes without end
 * does not flood the page. The page sends it a `RunRequest`, without the expected values (2.5).
 */
export type RunMessage =
  | { readonly type: 'started' }
  | { readonly type: 'loaded' }
  | { readonly type: 'load_error'; readonly error: RunLoadError }
  | { readonly type: 'result'; readonly index: number; readonly outcome: TestOutcome }
  | { readonly type: 'log'; readonly test?: number; readonly line: string }
  | { readonly type: 'done' };
