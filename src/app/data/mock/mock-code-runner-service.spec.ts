import { TestBed } from '@angular/core/testing';

import type { Attempt } from '../attempt';
import { RUN_TIME_LIMIT_MS, TEST_TIME_LIMIT_MS } from '../code-runner/run-limits';
import type { RunRequest } from '../code-runner/run-result';
import { DataError } from '../data-error';
import { FakeWorker, RUN_IN_THREAD, type WorkerScript } from './code-runner/code-runner-testing';
import { CODE_RUNNER_WORKER } from './code-runner/code-runner-worker';
import { SAMPLE_CODE } from './fixtures/activity';
import { assignmentId, exerciseId } from './fixtures/exercises';
import { DAW_GROUP_ID, DAW_STUDENT_IDS, TEACHER_ID } from './fixtures/users';
import { MockCodeRunnerService } from './mock-code-runner-service';
import { MockDb } from './mock-db';
import { MockNetwork } from './mock-network';

const NOW = '2026-11-10T09:30:00.000Z';
const STUDENT = DAW_STUDENT_IDS[0];
const ATTEMPT_ID = 'a0000000-0000-4000-8000-000000000001';

describe('MockCodeRunnerService', () => {
  let service: MockCodeRunnerService;
  let db: MockDb;
  let workers: FakeWorker[];
  let script: WorkerScript;

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW);
    workers = [];
    script = RUN_IN_THREAD;
    TestBed.configureTestingModule({
      providers: [
        MockCodeRunnerService,
        {
          provide: CODE_RUNNER_WORKER,
          useValue: () => {
            const worker = new FakeWorker((request, self) => script(request, self));
            workers.push(worker);
            return worker as unknown as Worker;
          },
        },
      ],
    });
    TestBed.inject(MockNetwork).setLatency({ min: 0, max: 0 });
    db = TestBed.inject(MockDb);
    db.setSession(STUDENT);
    db.update('events', () => []);
    db.update('attempts', () => [attemptRow()]);
    service = TestBed.inject(MockCodeRunnerService);
  });

  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  function attemptRow(changes: Partial<Attempt> = {}): Attempt {
    return {
      id: ATTEMPT_ID,
      exerciseId: exerciseId(3),
      userId: STUDENT,
      assignmentId: assignmentId(DAW_GROUP_ID, 3),
      number: 1,
      currentCode: '',
      finalCode: null,
      status: 'in_progress',
      startedAt: '2026-11-10T09:00:00.000Z',
      finishedAt: null,
      updatedAt: '2026-11-10T09:00:00.000Z',
      ...changes,
    };
  }

  function storedAttempt(): Attempt | undefined {
    return db.tables().attempts.find((attempt) => attempt.id === ATTEMPT_ID);
  }

  describe('check', () => {
    const CHECK = {
      code: SAMPLE_CODE[3].solved,
      functionName: 'sum',
      tests: [
        { input: [[1, 2, 3]], expectedOutput: 6, isHidden: false },
        { input: [[7, -3, 1]], expectedOutput: 6, isHidden: true },
      ],
    };

    it("runs the teacher's solution against the tests of the form, hidden ones in detail", async () => {
      db.setSession(TEACHER_ID);

      const result = await service.check(CHECK);

      expect(result.status).toBe('tests_failed');
      expect(result.results).toEqual([
        {
          testId: 'test-1',
          passed: true,
          timeout: false,
          input: [[1, 2, 3]],
          expected: 6,
          actual: 6,
        },
        {
          testId: 'test-2',
          passed: false,
          timeout: false,
          input: [[7, -3, 1]],
          expected: 6,
          actual: 5,
        },
      ]);
      // Nothing is kept
      expect(db.tables().events).toEqual([]);
      expect(storedAttempt()?.currentCode).toBe('');
    });

    it('is only for the staff', async () => {
      await expect(service.check(CHECK)).rejects.toMatchObject({ kind: 'forbidden' });
      expect(workers).toEqual([]);
    });
  });

  it('passes exercise 3 with its solution, saving the code and recording the run', async () => {
    const result = await service.run(ATTEMPT_ID, SAMPLE_CODE[3].solved);

    expect(result.status).toBe('passed');
    expect(result.results).toHaveLength(6);
    expect(result.results[0]).toEqual({
      testId: expect.any(String),
      passed: true,
      timeout: false,
      input: [[1, 2, 3]],
      expected: 6,
      actual: 6,
    });
    expect(storedAttempt()).toMatchObject({
      currentCode: SAMPLE_CODE[3].solved,
      status: 'passed',
      updatedAt: NOW,
    });
    expect(db.tables().events).toEqual([
      {
        id: expect.any(String),
        attemptId: ATTEMPT_ID,
        type: 'run',
        timestamp: NOW,
        detail: { passed: 6, failed: 0, failedTestIds: [] },
      },
    ]);
    expect(workers).toHaveLength(1);
    expect(workers[0].terminated).toBe(true);
  });

  it('only changes the attempt that ran', async () => {
    const other = attemptRow({
      id: 'a0000000-0000-4000-8000-000000000002',
      exerciseId: exerciseId(4),
    });
    db.update('attempts', (rows) => [...rows, other]);

    await service.run(ATTEMPT_ID, SAMPLE_CODE[3].solved);

    expect(db.tables().attempts.find((attempt) => attempt.id === other.id)).toEqual(other);
  });

  it('fails with the typical mistake, counting the hidden tests among the failed ones', async () => {
    const result = await service.run(ATTEMPT_ID, SAMPLE_CODE[3].partial);

    expect(result.status).toBe('tests_failed');
    expect(result.results[0]).toMatchObject({ passed: false, actual: Number.NaN });
    expect(storedAttempt()?.status).toBe('tests_failed');
    const [event] = db.tables().events;
    expect(event.detail).toEqual({
      passed: 0,
      failed: 6,
      failedTestIds: result.results.map((test) => test.testId),
    });
  });

  it('gives each visible test what the code wrote with console, and never a hidden one', async () => {
    const result = await service.run(
      ATTEMPT_ID,
      "console.log('cargado');\nfunction sum(v) { console.log('v', v); return 0; }",
    );

    expect(result.loadLogs).toEqual({ lines: ['cargado'], truncated: false });
    expect(result.results[0].logs).toEqual({ lines: ['v [1, 2, 3]'], truncated: false });
    for (const test of result.results) {
      expect(test.logs === undefined).toBe(test.input === undefined);
    }
  });

  it('keeps the lines of a test that timed out, and those of loading only once', async () => {
    script = (request, worker) => {
      worker.emit({ type: 'started' });
      worker.emit({ type: 'log', line: 'cargado' });
      worker.emit({ type: 'loaded' });
      for (const [index, input] of request.inputs.entries()) {
        worker.emit({ type: 'log', test: index, line: JSON.stringify(input) });
        if (JSON.stringify(input) === '[[5]]') return;
        worker.emit({ type: 'result', index, outcome: { ok: true, value: 6 } });
      }
      worker.emit({ type: 'done' });
    };
    const running = service.run(ATTEMPT_ID, 'function sum(v) { /* endless with [5] */ }');

    await vi.advanceTimersByTimeAsync(TEST_TIME_LIMIT_MS);
    const result = await running;

    expect(workers).toHaveLength(2);
    expect(result.loadLogs).toEqual({ lines: ['cargado'], truncated: false });
    expect(result.results[1]).toMatchObject({ timeout: true, logs: { lines: ['[[5]]'] } });
    for (const test of result.results.filter(({ input }) => input !== undefined)) {
      expect(test.logs?.lines).toEqual([JSON.stringify(test.input)]);
    }
  });

  it('uses a new Worker for each run', async () => {
    await service.run(ATTEMPT_ID, SAMPLE_CODE[3].partial);
    await service.run(ATTEMPT_ID, SAMPLE_CODE[3].solved);

    expect(workers).toHaveLength(2);
  });

  /** A Worker whose function never ends with the inputs `endless` accepts, and returns 6 otherwise. */
  function endlessWith(
    endless: (input: readonly unknown[]) => boolean,
    requests: RunRequest[] = [],
  ): WorkerScript {
    return (request, worker) => {
      requests.push(request);
      worker.emit({ type: 'started' });
      worker.emit({ type: 'loaded' });
      for (const [index, input] of request.inputs.entries()) {
        if (endless(input)) return;
        worker.emit({ type: 'result', index, outcome: { ok: true, value: 6 } });
      }
      worker.emit({ type: 'done' });
    };
  }

  it('times out a test that does not end and runs the next ones in a new Worker, as execute does', async () => {
    const requests: RunRequest[] = [];
    script = endlessWith((input) => JSON.stringify(input) === '[[5]]', requests);
    const running = service.run(ATTEMPT_ID, 'function sum(v) { /* endless with [5] */ }');

    await vi.advanceTimersByTimeAsync(TEST_TIME_LIMIT_MS - 1);
    expect(workers[0].terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const result = await running;

    expect(workers.map((worker) => worker.terminated)).toEqual([true, true]);
    // The second Worker starts with the test after the one that timed out
    expect(requests[1].inputs).toEqual(requests[0].inputs.slice(2));
    expect(result.status).toBe('tests_failed');
    expect(result.results.map((test) => [test.passed, test.timeout])).toEqual([
      [true, false],
      [false, true],
      [false, false],
      [false, false],
      [false, false],
      [false, false],
    ]);
  });

  it('ends the run when its last test times out', async () => {
    script = endlessWith((input) => JSON.stringify(input) === '[[-4,-6]]');
    const running = service.run(ATTEMPT_ID, 'function sum(v) { /* endless with the last */ }');

    await vi.advanceTimersByTimeAsync(TEST_TIME_LIMIT_MS);
    const result = await running;

    expect(workers).toHaveLength(1);
    expect(workers[0].terminated).toBe(true);
    expect(result.results.map((test) => test.timeout)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
  });

  it('ends the whole run after its time limit, however many tests time out', async () => {
    script = endlessWith(() => true);
    let settled = false;
    const running = service
      .run(ATTEMPT_ID, 'function sum(v) { while (true) {} }')
      .finally(() => (settled = true));

    await vi.advanceTimersByTimeAsync(RUN_TIME_LIMIT_MS - 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const result = await running;

    expect(workers.every((worker) => worker.terminated)).toBe(true);
    expect(result.results.every((test) => test.timeout)).toBe(true);
  });

  it('gives the loading of the code the time of the run, not that of a test', async () => {
    script = (_request, worker) => worker.emit({ type: 'started' }); // loads forever
    let settled = false;
    const running = service.run(ATTEMPT_ID, 'while (true) {}').finally(() => (settled = true));

    await vi.advanceTimersByTimeAsync(RUN_TIME_LIMIT_MS - 1);
    expect(settled).toBe(false);
    expect(workers).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    const result = await running;

    expect(workers[0].terminated).toBe(true);
    expect(result.results.every((test) => test.timeout)).toBe(true);
  });

  it('counts the time limit from the start of the tests, not from creating the Worker', async () => {
    script = () => undefined; // still downloading
    let settled = false;
    void service.run(ATTEMPT_ID, SAMPLE_CODE[3].solved).finally(() => (settled = true));

    await vi.advanceTimersByTimeAsync(RUN_TIME_LIMIT_MS * 2);

    expect(settled).toBe(false);
    expect(workers[0].terminated).toBe(false);
  });

  it('reports code that does not load, saving it as it is', async () => {
    const result = await service.run(ATTEMPT_ID, 'function sum(v) {');

    expect(result.loadError).toEqual({
      kind: 'invalid_code',
      message: expect.any(String),
      line: 1,
    });
    expect(result.results.every((test) => !test.passed)).toBe(true);
    expect(storedAttempt()).toMatchObject({
      currentCode: 'function sum(v) {',
      status: 'tests_failed',
    });
    expect(workers[0].terminated).toBe(true);
  });

  describe('the line of a syntax error, which V8 does not give in new Function (7.4n4)', () => {
    it('takes it from the parser of Prettier, as «Formatear» says it', async () => {
      const code = 'function sum(v) {\n  return v.reduce((a, b) => a + b, 0;\n}';

      const result = await service.run(ATTEMPT_ID, code);

      expect(result.loadError).toEqual({
        kind: 'invalid_code',
        message: expect.stringMatching(/^SyntaxError: /),
        line: 2,
      });
    });

    it('keeps the line the engine gave', async () => {
      script = (_request, worker) =>
        worker.emit({
          type: 'load_error',
          error: { kind: 'invalid_code', message: 'SyntaxError: x', line: 3 },
        });

      const result = await service.run(ATTEMPT_ID, 'function sum(v) {');

      expect(result.loadError).toEqual({
        kind: 'invalid_code',
        message: 'SyntaxError: x',
        line: 3,
      });
    });

    it('gives none when the parser finds nothing wrong', async () => {
      script = (_request, worker) =>
        worker.emit({ type: 'load_error', error: { kind: 'invalid_code', message: 'Error: x' } });

      const result = await service.run(ATTEMPT_ID, SAMPLE_CODE[3].solved);

      expect(result.loadError).toEqual({ kind: 'invalid_code', message: 'Error: x' });
    });

    it('does not let the time of the run end it while it looks for the line', async () => {
      const running = service.run(ATTEMPT_ID, 'function sum(v) {');
      await vi.advanceTimersByTimeAsync(RUN_TIME_LIMIT_MS * 2);

      expect((await running).loadError).toMatchObject({ kind: 'invalid_code', line: 1 });
    });
  });

  it('fails with an unknown error when the Worker breaks, leaving the attempt as it was', async () => {
    script = (_request, worker) => worker.onerror?.(new ErrorEvent('error'));

    await expect(service.run(ATTEMPT_ID, SAMPLE_CODE[3].solved)).rejects.toEqual(
      new DataError('unknown', 'The code runner failed'),
    );
    expect(workers[0].terminated).toBe(true);
    expect(storedAttempt()?.status).toBe('in_progress');
    expect(db.tables().events).toEqual([]);
  });

  it('does not run a submitted attempt', async () => {
    db.update('attempts', () => [attemptRow({ status: 'submitted' })]);

    await expect(service.run(ATTEMPT_ID, '')).rejects.toMatchObject({ kind: 'invalid' });
    expect(workers).toEqual([]);
  });

  it('does not run an attempt its student no longer works on (D-063)', async () => {
    const closed = { kind: 'forbidden', message: 'The exercise is not open' };
    const blocks = db.tables().classBlocks;
    const enrollments = db.tables().enrollments;

    // Its block was hidden
    db.update('classBlocks', () => blocks.map((block) => ({ ...block, isHidden: true })));
    await expect(service.run(ATTEMPT_ID, '')).rejects.toMatchObject(closed);

    // Its student left the group
    db.update('classBlocks', () => blocks);
    db.update('enrollments', () => enrollments.filter(({ userId }) => userId !== STUDENT));
    await expect(service.run(ATTEMPT_ID, '')).rejects.toMatchObject(closed);

    // It was left without assignment: its group was deleted
    db.update('enrollments', () => enrollments);
    db.update('attempts', () => [attemptRow({ assignmentId: null })]);
    await expect(service.run(ATTEMPT_ID, '')).rejects.toMatchObject(closed);
    expect(workers).toEqual([]);
  });

  it('hides the attempts of other students', async () => {
    db.update('attempts', () => [attemptRow({ userId: DAW_STUDENT_IDS[1] })]);

    await expect(service.run(ATTEMPT_ID, '')).rejects.toMatchObject({ kind: 'not_found' });
  });

  it('goes through the simulated network', async () => {
    TestBed.inject(MockNetwork).failNextRequest('network');

    await expect(service.run(ATTEMPT_ID, '')).rejects.toMatchObject({ kind: 'network' });
    expect(workers).toEqual([]);
  });
});

describe('CODE_RUNNER_WORKER', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates a module Worker from the worker file', () => {
    const created: [URL, WorkerOptions][] = [];
    vi.stubGlobal(
      'Worker',
      class {
        constructor(url: URL, options: WorkerOptions) {
          created.push([url, options]);
        }
      },
    );

    TestBed.inject(CODE_RUNNER_WORKER)();

    expect(created).toHaveLength(1);
    // The builder bundles the worker file on its own, with a name of its choice
    expect(String(created[0][0])).toMatch(/worker_file/);
    expect(created[0][1]).toEqual({ type: 'module' });
  });
});
