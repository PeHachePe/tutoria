import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { type AppTool, runTool } from '../../core/tools/app-tool';
import type { Attempt, RunResult } from '../../data/attempt';
import { type ActionError, AttemptStore } from './attempt-store';
import { TutorStore } from './tutor-store';
import { workspaceTools } from './workspace-tools';

describe('workspaceTools', () => {
  let current: ReturnType<typeof signal<Partial<Attempt> | undefined>>;
  let tutor: { mark: ReturnType<typeof vi.fn>; pointAt: ReturnType<typeof vi.fn> };
  let attemptStore: {
    attempt: typeof current;
    canRun: ReturnType<typeof signal<boolean>>;
    run: ReturnType<typeof vi.fn>;
    lastRun: ReturnType<typeof signal<RunResult | undefined>>;
    actionError: ReturnType<typeof signal<ActionError | undefined>>;
  };
  let tools: AppTool[];

  const use = (name: string, args: unknown) =>
    runTool(
      tools.find((tool) => tool.name === name)!,
      args,
    );

  beforeEach(() => {
    current = signal<Partial<Attempt> | undefined>({ assignmentId: 'a-1' });
    tutor = { mark: vi.fn(), pointAt: vi.fn() };
    attemptStore = {
      attempt: current,
      canRun: signal(true),
      run: vi.fn(() => Promise.resolve()),
      lastRun: signal<RunResult | undefined>(undefined),
      actionError: signal<ActionError | undefined>(undefined),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AttemptStore, useValue: attemptStore },
        { provide: TutorStore, useValue: tutor },
      ],
    });
    tools = TestBed.runInInjectionContext(() => workspaceTools());
  });

  it('are the tools of the workspace, open to WebMCP but running the tests (2.5f)', () => {
    expect(tools.map((tool) => [tool.name, tool.webMcp])).toEqual([
      ['highlightLines', true],
      ['pointAt', true],
      ['runTests', false],
    ]);
  });

  it('run the tests, as «Ejecutar» does, and say how it went (2.5f)', async () => {
    const result = (passed: boolean) => ({ testId: 't', passed, timeout: false });
    attemptStore.run.mockImplementation(() => {
      attemptStore.lastRun.set({
        status: 'tests_failed',
        results: [result(true), result(false), result(true)],
      });
      return Promise.resolve();
    });
    expect(await use('runTests', {})).toEqual({ ok: true, result: { passed: 2, total: 3 } });

    attemptStore.run.mockImplementation(() => {
      attemptStore.lastRun.set({
        status: 'tests_failed',
        results: [result(false)],
        loadError: { kind: 'invalid_code', message: 'SyntaxError: x' },
      });
      return Promise.resolve();
    });
    expect(await use('runTests', {})).toEqual({ ok: true, result: { loaded: false } });
  });

  it('say why the tests did not run', async () => {
    attemptStore.run.mockImplementation(() => {
      attemptStore.actionError.set({ action: 'run', error: new Error('offline') });
      return Promise.resolve();
    });
    expect(await use('runTests', {})).toEqual({ ok: false, error: 'The tests could not run' });
    attemptStore.canRun.set(false);
    expect(await use('runTests', {})).toEqual({
      ok: false,
      error: 'The tests cannot run now: the attempt is submitted, running or open elsewhere',
    });
  });

  it('mark lines of the code with their notes', async () => {
    const lines = [{ line: 3, note: 'Revisa la condición' }, { line: 5 }];
    expect(await use('highlightLines', { lines })).toEqual({
      ok: true,
      result: { marked: [3, 5] },
    });
    expect(tutor.mark).toHaveBeenCalledWith(lines);
  });

  it('point at an example, the failing test or the hidden checks', async () => {
    expect(await use('pointAt', { target: 'example', example: 2 })).toEqual({
      ok: true,
      result: { pointed: 'example' },
    });
    expect(tutor.pointAt).toHaveBeenLastCalledWith('example', 2);
    await use('pointAt', { target: 'failingTest', example: 2 });
    expect(tutor.pointAt).toHaveBeenLastCalledWith('failingTest', undefined);
    expect(await use('pointAt', { target: 'example' })).toEqual({
      ok: false,
      error: 'Say which example, from 1',
    });
  });
});
