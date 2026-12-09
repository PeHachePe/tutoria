import { inject, Service } from '@angular/core';

import type { RunResult } from '../attempt';
import {
  appendLog,
  buildRunResult,
  checkRunTests,
  runEventDetail,
  type ConsoleLogs,
  type RunLoadError,
  type RunOutcome,
  type RunRequest,
  type SolutionCheck,
  type TestOutcome,
} from '../code-runner/run-result';
import { RUN_TIME_LIMIT_MS, TEST_TIME_LIMIT_MS } from '../code-runner/run-limits';
import { CodeRunnerService } from '../code-runner-service';
import { formatCode } from '../../shared/code-editor/format-code';
import { DataError } from '../data-error';
import { CODE_RUNNER_WORKER } from './code-runner/code-runner-worker';
import type { RunMessage } from './code-runner/run-protocol';
import { findOwnAttempt, findRow, now, requireOpenAttempt } from './mock-access';
import { MockDb } from './mock-db';
import { MockNetwork } from './mock-network';

/**
 * The load error with the line of a syntax error, which V8 does not give in `new Function`
 * (run-job.ts): the parser of Prettier says it, the same line «Formatear» gives (7.4n4). Code it
 * reads without errors, or a parser that did not download, leaves it without a line, as before.
 */
async function withSyntaxLine(error: RunLoadError, code: string): Promise<RunLoadError> {
  if (error.kind !== 'invalid_code' || error.line !== undefined) return error;
  const formatted = await formatCode(code, 0);
  return !formatted.ok && formatted.line !== undefined ? { ...error, line: formatted.line } : error;
}

/**
 * Runs the tests in a Web Worker (4.3) and does what the Edge Function `execute` will do (2.3):
 * saves the code, compares outside the student's code, sets `passed` or `tests_failed` and records
 * the `run` event. The page ends the Worker when a test or the run runs out of time, so an endless
 * loop never hangs it.
 */
@Service({ autoProvided: false })
export class MockCodeRunnerService extends CodeRunnerService {
  private readonly db = inject(MockDb);
  private readonly network = inject(MockNetwork);
  private readonly createWorker = inject(CODE_RUNNER_WORKER);

  async run(attemptId: string, code: string): Promise<RunResult> {
    const { functionName, tests } = await this.network.request(() => {
      const tables = this.db.tables();
      const attempt = findOwnAttempt(tables, this.db.requireUser(), attemptId);
      if (attempt.status === 'submitted') {
        throw new DataError('invalid', 'A submitted attempt cannot run again');
      }
      requireOpenAttempt(tables, attempt);
      return {
        functionName: findRow(tables.exercises, attempt.exerciseId).functionName,
        tests: tables.tests
          .filter((test) => test.exerciseId === attempt.exerciseId)
          .sort((a, b) => a.position - b.position),
      };
    });
    const outcome = await this.execute({
      code,
      functionName,
      inputs: tests.map((test) => test.input),
    });
    const result = buildRunResult(tests, outcome);
    this.record(attemptId, code, result);
    return result;
  }

  /** As `execute` does without an attempt (4.3c): only for the staff, and nothing is kept. */
  async check(check: SolutionCheck): Promise<RunResult> {
    await this.network.request(() => this.db.requireUser('teacher', 'admin'));
    const tests = checkRunTests(check);
    const outcome = await this.execute({
      code: check.code,
      functionName: check.functionName,
      inputs: tests.map((test) => test.input),
    });
    return buildRunResult(tests, outcome, { revealHidden: true });
  }

  /**
   * Runs the request in Workers and gathers what they report, with the limits of `execute`: a test
   * that runs out of time ends its Worker, and the next tests go on in a new one, which loads the
   * code again (so, unlike QuickJS, it starts without what the code kept from the earlier tests);
   * the time of the run counts from the start of the first one. What the code writes with `console`
   * is kept line by line, so a test that runs out of time keeps it too; loading the code again
   * writes its lines again, so only the first load counts.
   */
  private execute(request: RunRequest): Promise<RunOutcome> {
    return new Promise((resolve, reject) => {
      const outcomes: (TestOutcome | undefined)[] = [];
      const logs: (ConsoleLogs | undefined)[] = [];
      let loadLogs: ConsoleLogs | undefined;
      let worker: Worker;
      let runTimer: ReturnType<typeof setTimeout> | undefined;
      let testTimer: ReturnType<typeof setTimeout> | undefined;
      const stopWorker = () => {
        clearTimeout(testTimer);
        worker.terminate();
      };
      const finish = (outcome: RunOutcome) => {
        clearTimeout(runTimer);
        stopWorker();
        resolve({
          ...outcome,
          ...(loadLogs ? { loadLogs } : {}),
          // Dense, so a test that wrote nothing is `undefined` and not a hole
          ...(logs.length > 0 ? { logs: Array.from(logs) } : {}),
        });
      };
      /** The test at `index` starts now; past the last one, nothing does. */
      const startTest = (index: number) => {
        clearTimeout(testTimer);
        if (index >= request.inputs.length) return;
        testTimer = setTimeout(() => {
          // Its outcome stays undefined: it timed out
          stopWorker();
          if (index + 1 < request.inputs.length) start(index + 1);
          else finish({ outcomes });
        }, TEST_TIME_LIMIT_MS);
      };
      /** A new Worker with the tests from `first` on. */
      const start = (first: number) => {
        worker = this.createWorker();
        worker.onmessage = ({ data }: MessageEvent<RunMessage>) => {
          switch (data.type) {
            case 'started':
              // Counted from the first, so downloading the Worker on a slow device takes no time
              runTimer ??= setTimeout(() => finish({ outcomes }), RUN_TIME_LIMIT_MS);
              break;
            case 'loaded':
              startTest(first);
              break;
            case 'result':
              outcomes[first + data.index] = data.outcome;
              startTest(first + data.index + 1);
              break;
            case 'log':
              if (data.test !== undefined) {
                logs[first + data.test] = appendLog(logs[first + data.test], data.line);
              } else if (first === 0) {
                loadLogs = appendLog(loadLogs, data.line);
              }
              break;
            case 'load_error':
              // Nothing else ends the run while the line of a syntax error is looked for
              clearTimeout(runTimer);
              stopWorker();
              void withSyntaxLine(data.error, request.code).then((loadError) =>
                finish({ outcomes, loadError }),
              );
              break;
            case 'done':
              finish({ outcomes });
              break;
          }
        };
        // The Worker could not start (its file did not download) or broke outside the student's code
        worker.onerror = (event) => {
          event.preventDefault();
          clearTimeout(runTimer);
          stopWorker();
          reject(new DataError('unknown', 'The code runner failed'));
        };
        worker.postMessage({ ...request, inputs: request.inputs.slice(first) });
      };
      start(0);
    });
  }

  /** What the server keeps of a run: the code, the new status and the `run` event (2.8). */
  private record(attemptId: string, code: string, result: RunResult): void {
    const timestamp = now();
    this.db.update('attempts', (rows) =>
      rows.map((row) =>
        row.id === attemptId
          ? { ...row, currentCode: code, status: result.status, updatedAt: timestamp }
          : row,
      ),
    );
    this.db.update('events', (rows) => [
      ...rows,
      {
        id: crypto.randomUUID(),
        attemptId,
        type: 'run',
        timestamp,
        detail: runEventDetail(result),
      },
    ]);
  }
}
