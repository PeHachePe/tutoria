import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { TEACHER_PARAMS } from '../../core/app-paths';
import { DataError } from '../../data/data-error';
import { GroupService } from '../../data/group-service';
import { LiveService } from '../../data/live-service';
import { testEvents as e } from '../../data/process-event-testing';
import type { LiveAttemptDetail, LiveSnapshot } from '../../data/live-service';
import { LIVE_ACTIVITY_MINUTES } from './activity-by-minute';
import { STUDENTS, testDetail, testInteraction } from './live-testing';
import {
  ATTENDED_STORAGE_KEY,
  LIVE_CLOCK_MS,
  LIVE_LISTEN_TIMEOUT_MS,
  LiveStore,
  pickSelection,
} from './live-store';
import {
  ago,
  BLOCK_EXERCISES,
  FakeLiveService,
  GROUP_EXERCISES,
  GROUPS,
  MINUTE,
  NOW,
  OTHER_BLOCK_EXERCISES,
  testAttempt,
  testSnapshot,
} from './live-testing';

describe('LiveStore', () => {
  let service: FakeLiveService;
  let setExamMode: ReturnType<typeof vi.fn<(groupId: string, on: boolean) => Promise<void>>>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(NOW);
    service = new FakeLiveService();
    service.snapshots = () => Promise.resolve(groupSnapshot());
    setExamMode = vi.fn(() => Promise.resolve());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        LiveStore,
        { provide: LiveService, useValue: service },
        { provide: GroupService, useValue: { setExamMode } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  async function settle(): Promise<void> {
    await TestBed.inject(ApplicationRef).whenStable();
  }

  /** A snapshot of the whole group g1. */
  function groupSnapshot(overrides: Partial<LiveSnapshot> = {}): LiveSnapshot {
    return testSnapshot({ exercises: GROUP_EXERCISES, ...overrides });
  }

  async function open(query: Record<string, string>): Promise<void> {
    await TestBed.inject(Router).navigate([], { queryParams: query });
  }

  async function create(): Promise<LiveStore> {
    const store = TestBed.inject(LiveStore);
    await settle();
    return store;
  }

  describe('without a block in the URL', () => {
    it('reads the group, picks the block and reads it, out of class the latest one', async () => {
      const store = await create();

      expect(service.snapshotCalls).toEqual(['g1/todos', 'g1/b2']);
      expect(store.group()).toBe(GROUPS[0]);
      expect(store.blocks()).toBe(GROUPS[0].blocks);
      expect(store.selection()).toEqual({ group: GROUPS[0], blockId: 'b2' });
      expect(store.rows().map((row) => row.student.id)).toEqual(['ana', 'bea', 'cai']);
      expect(store.exercises()).toBe(GROUP_EXERCISES);
      expect(store.blockExercises()).toEqual(OTHER_BLOCK_EXERCISES);
      expect(store.isLoading()).toBe(false);
    });

    it('reads once when the class is split and it picks the whole class', async () => {
      service.snapshots = () =>
        Promise.resolve(
          groupSnapshot({
            attempts: [
              testAttempt('a1', 'ana', { updatedAt: ago(1) }),
              testAttempt('b3', 'bea', { assignmentId: 'as3', updatedAt: ago(1) }),
            ],
          }),
        );

      const store = await create();

      expect(service.snapshotCalls).toEqual(['g1/todos']);
      expect(store.selection()).toEqual({ group: GROUPS[0], blockId: null });
      expect(store.blockExercises()).toBe(GROUP_EXERCISES);
    });

    it('has no selection while it picks the block, though it knows the group', async () => {
      // The group arrives; the block it picks never does
      service.snapshots = (_, blockId) =>
        blockId === null ? Promise.resolve(groupSnapshot()) : new Promise(() => undefined);

      const store = TestBed.inject(LiveStore);
      await vi.waitFor(() => {
        TestBed.tick();
        expect(service.snapshotCalls).toEqual(['g1/todos', 'g1/b2']);
      });

      expect(store.group()).toBe(GROUPS[0]);
      expect(store.selection()).toBeUndefined();
      expect(store.blockExercises()).toEqual([]);
    });
  });

  it('reads once the block of the URL', async () => {
    await open({ [TEACHER_PARAMS.group]: 'g1', [TEACHER_PARAMS.block]: 'b1' });

    const store = await create();

    expect(service.snapshotCalls).toEqual(['g1/b1']);
    expect(store.selection()).toEqual({ group: GROUPS[0], blockId: 'b1' });
    expect(store.blockExercises()).toEqual(BLOCK_EXERCISES);
  });

  it('reads once the whole class of the URL', async () => {
    await open({ [TEACHER_PARAMS.block]: 'todos' });

    const store = await create();

    expect(service.snapshotCalls).toEqual(['g1/todos']);
    expect(store.selection()?.blockId).toBeNull();
  });

  it('applies the live changes and moves its clock with them', async () => {
    const store = await create();
    vi.setSystemTime(NOW + 5000);

    service.send({ type: 'attempt', attempt: testAttempt('a1', 'ana', { startedAt: NOW }) });

    expect(store.rows()[0].attempt?.id).toBe('a1');
    expect(store.now()).toBe(NOW + 5000);
    expect(store.figures().working).toBe(1);
  });

  it('keeps the changes that arrive while the snapshot loads', async () => {
    service.duringSnapshot = () =>
      service.send({ type: 'attempt', attempt: testAttempt('a1', 'bea', { updatedAt: NOW }) });

    const store = await create();

    expect(store.rows()[1].attempt?.id).toBe('a1');
  });

  it('reads the snapshot only once the watch is ready, so no change falls in between', async () => {
    let ready!: () => void;
    service.ready = () => new Promise((resolve) => (ready = resolve));

    const store = TestBed.inject(LiveStore);
    // Not settle(): the app is not stable while the store waits
    await vi.waitFor(() => expect(service.listener).not.toBeNull());
    expect(service.snapshotCalls).toEqual([]);

    ready();
    await settle();
    expect(service.snapshotCalls).toEqual(['g1/todos', 'g1/b2']);
    expect(store.selection()?.blockId).toBe('b2');
  });

  it('does not read the snapshot of a load left behind while it waited for its watch', async () => {
    const readies: (() => void)[] = [];
    service.ready = () => new Promise((resolve) => readies.push(resolve));
    const store = TestBed.inject(LiveStore);
    await vi.waitFor(() => expect(readies).toHaveLength(1));

    await open({ [TEACHER_PARAMS.group]: 'g2' });
    await vi.waitFor(() => expect(readies).toHaveLength(2));
    readies[0]();
    readies[1]();
    await settle();

    expect(service.snapshotCalls.every((call) => call.startsWith('g2/'))).toBe(true);
    expect(store.group()?.id).toBe('g2');
  });

  describe('the exam mode (7.4i2, D-150)', () => {
    it('says whether the group followed has it on, from the list', async () => {
      service.groups = () => Promise.resolve([GROUPS[0], { ...GROUPS[1], examMode: true }]);
      const store = await create();
      expect(store.examMode()).toBe(false);

      await open({ [TEACHER_PARAMS.group]: 'g2' });
      await settle();

      expect(store.examMode()).toBe(true);
    });

    it('switches it at once, before the server answers', async () => {
      let answer!: () => void;
      setExamMode.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      const store = await create();

      const switching = store.setExamMode(true);

      expect(store.examMode()).toBe(true);
      expect(setExamMode).toHaveBeenCalledWith('g1', true);
      answer();
      await switching;
      expect(store.examMode()).toBe(true);
    });

    it('puts it back as it was when the change fails, which it throws', async () => {
      const error = new DataError('network');
      setExamMode.mockRejectedValue(error);
      const store = await create();

      await expect(store.setExamMode(true)).rejects.toBe(error);

      expect(store.examMode()).toBe(false);
      expect(store.groups()[0].examMode).toBe(false);
    });

    it('is off, and does nothing, without a group', async () => {
      service.groups = () => Promise.resolve([]);
      const store = await create();

      await store.setExamMode(true);

      expect(store.examMode()).toBe(false);
      expect(setExamMode).not.toHaveBeenCalled();
    });
  });

  describe('listening()', () => {
    it('resolves once the watch of the group is ready, before the snapshot', async () => {
      let ready!: () => void;
      service.ready = () => new Promise((resolve) => (ready = resolve));
      const store = TestBed.inject(LiveStore);
      await vi.waitFor(() => expect(service.listener).not.toBeNull());
      const heard = vi.fn();

      void store.listening('g1').then(heard);
      await Promise.resolve();
      expect(heard).not.toHaveBeenCalled();

      ready();
      await vi.waitFor(() => expect(heard).toHaveBeenCalled());
    });

    it('resolves at once when it already listens to the group', async () => {
      const store = await create();

      await expect(store.listening('g1')).resolves.toBeUndefined();
    });

    it('waits for the group the URL is about to follow, not the one it hears now', async () => {
      const readies: (() => void)[] = [];
      service.ready = () => new Promise((resolve) => readies.push(resolve));
      const store = TestBed.inject(LiveStore);
      await vi.waitFor(() => expect(readies).toHaveLength(1));
      const heard = vi.fn();
      void store.listening('g2').then(heard);

      readies[0]();
      await vi.waitFor(() => expect(service.snapshotCalls).not.toEqual([]));
      expect(heard).not.toHaveBeenCalled();

      await open({ [TEACHER_PARAMS.group]: 'g2' });
      await vi.waitFor(() => expect(readies).toHaveLength(2));
      readies[1]();
      await vi.waitFor(() => expect(heard).toHaveBeenCalled());
    });

    it('does not take a watch left behind for the one of the URL', async () => {
      const readies: (() => void)[] = [];
      service.ready = () => new Promise((resolve) => readies.push(resolve));
      const store = TestBed.inject(LiveStore);
      await vi.waitFor(() => expect(readies).toHaveLength(1));
      await open({ [TEACHER_PARAMS.group]: 'g2' });
      await vi.waitFor(() => expect(readies).toHaveLength(2));
      const heard = vi.fn();
      void store.listening('g1').then(heard);

      // The watch of g1 gets ready once the store already follows g2: it hears nothing of g1
      readies[0]();
      for (let i = 0; i < 5; i++) await Promise.resolve();
      expect(heard).not.toHaveBeenCalled();
    });

    it('does not wait for a group it will never watch, as one of another year', async () => {
      const store = await create();

      await expect(store.listening('past')).resolves.toBeUndefined();
    });

    it('stops waiting for a group it will never watch once its groups arrive', async () => {
      let groups!: (value: typeof GROUPS) => void;
      service.groups = () => new Promise((resolve) => (groups = resolve));
      const store = TestBed.inject(LiveStore);
      const heard = vi.fn();
      void store.listening('past').then(heard);
      await vi.waitFor(() => expect(service.listGroups).toHaveBeenCalled());

      groups(GROUPS);
      await settle();

      expect(heard).toHaveBeenCalled();
    });

    it('stops waiting after a while if the group is never heard, as when the groups fail', async () => {
      service.groups = () => Promise.reject(new DataError('network'));
      const store = await create();
      // Only now: Angular's scheduler, which settle() waits for, uses setTimeout too
      vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout'] });
      const heard = vi.fn();

      void store.listening('g1').then(heard);
      await vi.advanceTimersByTimeAsync(LIVE_LISTEN_TIMEOUT_MS - 1);
      expect(heard).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(heard).toHaveBeenCalled();
    });
  });

  it('ignores the changes of a previous selection and stops watching it', async () => {
    const store = await create();
    const previous = service.listener;

    await open({ [TEACHER_PARAMS.block]: 'b1' });
    await settle();
    previous?.({ type: 'attempt', attempt: testAttempt('a1', 'ana', { updatedAt: NOW }) });

    expect(service.stopped).toEqual(['g1']);
    expect(store.rows()[0].attempt).toBeNull();
  });

  it('applies a live change of another block of the group to its row', async () => {
    await open({ [TEACHER_PARAMS.block]: 'b1' });
    const store = await create();

    service.send({
      type: 'attempt',
      attempt: testAttempt('a3', 'ana', { assignmentId: 'as3', startedAt: NOW }),
    });

    expect(store.rows()[0]).toMatchObject({ exercise: OTHER_BLOCK_EXERCISES[0], position: 1 });
  });

  it('leaves the state as it was with a change of another group', async () => {
    const store = await create();
    const rows = store.rows();

    service.send({
      type: 'attempt',
      attempt: testAttempt('x1', 'ana', { assignmentId: 'elsewhere', updatedAt: NOW }),
    });

    expect(store.rows()).toBe(rows);
  });

  describe('an attempt that is not in the snapshot (4.1d)', () => {
    interface HeldDetails {
      resolve: (detail: LiveAttemptDetail) => void;
      reject: () => void;
    }

    /** Bea's attempt of yesterday, with the hint she asked for then. */
    const old = testAttempt('old', 'bea', { startedAt: ago(24 * 60), updatedAt: ago(24 * 60) });
    const oldHint = e.hint('old', ago(24 * 60));
    const oldDetail = testDetail({
      student: STUDENTS[1],
      attempt: old,
      events: [oldHint],
      interactions: [],
    });

    /** Answers of `attemptDetail()` that each test resolves or rejects when it wants. */
    function heldDetails(): HeldDetails {
      const held: HeldDetails = { resolve: () => undefined, reject: () => undefined };
      service.details = () =>
        new Promise((resolve, reject) => {
          held.resolve = resolve;
          held.reject = () => reject(new DataError('not_found'));
        });
      return held;
    }

    it('reads it when a tutor interaction of it arrives, with what happened in it before', async () => {
      service.details = () => Promise.resolve(oldDetail);
      const store = await create();
      const interaction = testInteraction('old', NOW);

      service.send({ type: 'interaction', interaction });
      await settle();

      expect(service.attemptDetail).toHaveBeenCalledWith('old');
      expect(store.rows()[1].attempt).toEqual(old);
      expect(store.activityOf('old')).toMatchObject({
        events: [oldHint],
        interactions: [interaction],
      });
    });

    it('reads it once, and applies after it what arrives while it reads', async () => {
      const held = heldDetails();
      const store = await create();
      const hint = e.hint('old', NOW);
      const interaction = testInteraction('old', NOW);

      service.send({ type: 'event', event: hint });
      service.send({ type: 'interaction', interaction });
      expect(store.activityOf('old')).toBeUndefined();
      held.resolve({ ...oldDetail, events: [oldHint, hint] });
      await settle();

      expect(service.attemptDetail).toHaveBeenCalledOnce();
      expect(store.activityOf('old')).toMatchObject({
        events: [oldHint, hint],
        interactions: [interaction],
      });
    });

    it('reads the history of an old attempt that enters with a change, not of a new one', async () => {
      service.details = () => Promise.resolve(oldDetail);
      const store = await create();
      const saved = { ...old, updatedAt: new Date(NOW).toISOString() };

      service.send({ type: 'attempt', attempt: testAttempt('new', 'cai', { startedAt: NOW }) });
      service.send({ type: 'attempt', attempt: saved });
      await settle();

      expect(service.attemptDetail.mock.calls).toEqual([['old']]);
      expect(store.activityOf('old')).toMatchObject({ attempts: [saved], events: [oldHint] });
    });

    it('does not read again one it could not read, and applies what arrived as before', async () => {
      const held = heldDetails();
      const store = await create();
      const saved = { ...old, updatedAt: new Date(NOW).toISOString() };

      service.send({ type: 'attempt', attempt: saved });
      held.reject();
      await settle();
      service.send({ type: 'event', event: e.run('old', NOW) });
      await settle();

      expect(service.attemptDetail).toHaveBeenCalledOnce();
      expect(store.activityOf('old')).toMatchObject({
        attempts: [saved],
        events: [{ type: 'run' }],
      });
    });

    it('reads one of another group once, and leaves the state as it was', async () => {
      service.details = () =>
        Promise.resolve({ ...oldDetail, attempt: { ...old, assignmentId: 'elsewhere' } });
      const store = await create();
      const rows = store.rows();

      service.send({ type: 'event', event: e.run('old', NOW) });
      await settle();
      service.send({ type: 'event', event: e.run('old', NOW) });
      await settle();

      expect(service.attemptDetail).toHaveBeenCalledOnce();
      expect(store.rows()).toBe(rows);
    });

    it('reads those of the changes that arrive while the snapshot loads', async () => {
      const interaction = testInteraction('old', NOW);
      service.details = () => Promise.resolve(oldDetail);
      service.duringSnapshot = () => service.send({ type: 'interaction', interaction });

      const store = await create();

      expect(service.attemptDetail).toHaveBeenCalledOnce();
      expect(store.activityOf('old')).toMatchObject({
        events: [oldHint],
        interactions: [interaction],
      });
    });

    it('loads anyway when it cannot read one that arrived while the snapshot loaded', async () => {
      service.details = () => Promise.reject(new DataError('not_found'));
      service.duringSnapshot = () =>
        service.send({ type: 'interaction', interaction: testInteraction('old', NOW) });

      const store = await create();
      service.send({ type: 'event', event: e.run('old', NOW) });
      await settle();

      expect(service.attemptDetail).toHaveBeenCalledOnce();
      expect(store.selection()?.blockId).toBe('b2');
      expect(store.activityOf('old')).toBeUndefined();
    });

    it('drops a read of a selection left behind', async () => {
      const held = heldDetails();
      const store = await create();

      service.send({ type: 'event', event: e.run('old', NOW) });
      await open({ [TEACHER_PARAMS.block]: 'b1' });
      await settle();
      held.resolve(oldDetail);
      await settle();

      expect(store.activityOf('old')).toBeUndefined();
    });
  });

  it('moves the clock every 15 s and stops it and the watch when destroyed', async () => {
    const store = await create();

    vi.advanceTimersByTime(LIVE_CLOCK_MS);
    expect(store.now()).toBe(NOW + LIVE_CLOCK_MS);

    TestBed.resetTestingModule();
    vi.advanceTimersByTime(LIVE_CLOCK_MS);
    expect(service.stopped).toEqual(['g1']);
  });

  describe('the queue', () => {
    const failing = (id: string, userId: string, assignmentId = 'as1') =>
      testAttempt(id, userId, { assignmentId, status: 'tests_failed', updatedAt: ago(1) });
    const stuck = (attemptId: string, at: number) =>
      testInteraction(attemptId, at, { trigger: 'question', studentMessage: 'no sé seguir' });

    it('puts every student of the group by reason, whatever their block', async () => {
      service.snapshots = () =>
        Promise.resolve(
          groupSnapshot({
            attempts: [failing('a1', 'ana'), failing('b3', 'bea', 'as3'), failing('c1', 'cai')],
            events: [
              ...[4, 3, 2].map((m) => e.run('a1', ago(m), ['e1-t1'])),
              e.hint('b3', ago(9), 3),
              e.run('b3', ago(8), ['e3-t1']),
            ],
            interactions: [stuck('c1', ago(20)), stuck('c1', ago(19))],
          }),
        );

      const store = await create();

      expect(store.queue().map((row) => [row.student.id, row.reason.kind])).toEqual([
        ['bea', 'hints_exhausted'],
        ['ana', 'stuck_failures'],
        ['cai', 'chat_stuck'],
      ]);
      expect(store.figures()).toMatchObject({ needHelp: 3, working: 3 });
    });

    it('serves first whoever has waited longest within a reason', async () => {
      service.snapshots = () =>
        Promise.resolve(
          groupSnapshot({
            attempts: [failing('a1', 'ana'), failing('b1', 'bea')],
            interactions: [
              stuck('a1', ago(4)),
              stuck('a1', ago(3)),
              stuck('b1', ago(8)),
              stuck('b1', ago(7)),
            ],
          }),
        );

      const store = await create();

      expect(store.queue().map((row) => row.student.id)).toEqual(['bea', 'ana']);
    });

    describe('who was attended (D-054)', () => {
      beforeEach(() => {
        service.snapshots = () =>
          Promise.resolve(
            groupSnapshot({
              attempts: [failing('a1', 'ana')],
              interactions: [stuck('a1', ago(4)), stuck('a1', ago(3))],
            }),
          );
      });

      it('keeps it in the tab, so a reload does not bring the student back', async () => {
        const store = await create();

        store.attend('ana');

        expect(JSON.parse(sessionStorage.getItem(ATTENDED_STORAGE_KEY) ?? '')).toEqual({
          ana: NOW,
        });
      });

      it('reads it when the panel opens again', async () => {
        sessionStorage.setItem(ATTENDED_STORAGE_KEY, JSON.stringify({ ana: NOW }));

        const store = await create();

        expect(store.queue()).toEqual([]);
      });

      it.each(['not json', '[1]', '{"ana":"now"}', 'null'])(
        'ignores what it cannot read: %s',
        async (saved) => {
          sessionStorage.setItem(ATTENDED_STORAGE_KEY, saved);

          const store = await create();

          expect(store.queue().map((row) => row.student.id)).toEqual(['ana']);
        },
      );

      it('undoes it: the student goes back to the queue, also after a reload', async () => {
        const store = await create();
        store.attend('ana');

        store.unattend('ana');

        expect(store.queue().map((row) => row.student.id)).toEqual(['ana']);
        expect(JSON.parse(sessionStorage.getItem(ATTENDED_STORAGE_KEY) ?? '')).toEqual({});
      });
    });

    it('takes an attended student out of the queue until a newer reason', async () => {
      service.snapshots = () =>
        Promise.resolve(
          groupSnapshot({
            attempts: [failing('a1', 'ana')],
            interactions: [stuck('a1', ago(4)), stuck('a1', ago(3))],
          }),
        );
      const store = await create();

      store.attend('ana');
      expect(store.queue()).toEqual([]);

      vi.setSystemTime(NOW + MINUTE);
      service.send({ type: 'interaction', interaction: stuck('a1', NOW + MINUTE) });
      expect(store.queue()).toEqual([]);
      for (const m of [3, 2, 1]) {
        service.send({ type: 'event', event: e.run('a1', NOW + MINUTE + m, ['e1-t1']) });
      }
      expect(store.queue().map((row) => row.reason.kind)).toEqual(['stuck_failures']);
    });
  });

  it('gives the live activity of an attempt of the group and its row in the queue', async () => {
    service.snapshots = () =>
      Promise.resolve(
        groupSnapshot({
          attempts: [testAttempt('a1', 'ana', { status: 'tests_failed', updatedAt: ago(9) })],
          events: [3, 2, 1].map((m) => e.run('a1', ago(m), ['e1-t1'])),
        }),
      );
    const store = await create();
    expect(store.activityOf('a1')?.student.id).toBe('ana');
    expect(store.activityOf('unknown')).toBeUndefined();
    expect(store.queuedFor('a1')?.student.id).toBe('ana');

    store.attend('ana');

    expect(store.queuedFor('a1')).toBeUndefined();
  });

  it('knows no attempt before the snapshot arrives', () => {
    service.snapshots = () => new Promise(() => undefined);

    expect(TestBed.inject(LiveStore).activityOf('a1')).toBeUndefined();
  });

  it('gives the figures and the class by exercise of the block shown', async () => {
    await open({ [TEACHER_PARAMS.block]: 'b1' });
    const submitted = (id: string, assignmentId: string) =>
      testAttempt(id, 'cai', {
        assignmentId,
        status: 'submitted',
        finishedAt: ago(2),
        updatedAt: ago(2),
      });
    service.snapshots = () =>
      Promise.resolve(
        groupSnapshot({ attempts: [submitted('a1', 'as1'), submitted('a2', 'as2')] }),
      );

    const store = await create();

    expect(store.figures()).toMatchObject({ inClass: true, working: 1, finished: 1, progress: 33 });
    expect(store.overview().exercises.map((item) => item.students.submitted.length)).toEqual([
      1, 1,
    ]);
  });

  it('tells the recent activity of the group, minute by minute, with its reading', async () => {
    service.snapshots = () =>
      Promise.resolve(
        groupSnapshot({
          attempts: [testAttempt('a1', 'ana', { startedAt: ago(3) })],
          events: [e.run('a1', ago(2)), e.hint('a1', ago(1))],
        }),
      );

    const store = await create();

    expect(store.activity()).toHaveLength(LIVE_ACTIVITY_MINUTES + 1);
    expect(store.activity().at(-3)).toEqual({ start: ago(2), runs: 1, hints: 0 });
    expect(store.activity().at(-2)).toEqual({ start: ago(1), runs: 0, hints: 1 });
    expect(store.rhythm()).toBe('starting');
  });

  it('has no rows nor selection without groups', async () => {
    service.groups = () => Promise.resolve([]);

    const store = await create();

    expect(store.hasNoGroups()).toBe(true);
    expect(store.group()).toBeUndefined();
    expect(store.blocks()).toEqual([]);
    expect(store.selection()).toBeUndefined();
    expect(store.rows()).toEqual([]);
    expect(store.exercises()).toEqual([]);
    expect(store.overview()).toEqual({ exercises: [], elsewhere: [] });
    expect(store.figures()).toMatchObject({ inClass: false, students: 0, progress: null });
    expect(store.activity()).toEqual([]);
    expect(store.rhythm()).toBeNull();
  });

  it('lists only the groups of the current year', async () => {
    const past = { ...GROUPS[0], id: 'past', schoolYear: '2020/21' };
    const next = { ...GROUPS[0], id: 'next', schoolYear: '2099/00' };
    service.groups = () => Promise.resolve([next, ...GROUPS, past]);

    const store = await create();

    expect(store.groups().map(({ id }) => id)).toEqual(GROUPS.map(({ id }) => id));
    expect(store.group()?.id).toBe(GROUPS[0].id);
  });

  it('reloads the groups when they failed', async () => {
    service.groups = () => Promise.reject(new DataError('network'));
    const store = await create();
    expect(store.error()).toBeInstanceOf(DataError);

    service.groups = () => Promise.resolve(GROUPS);
    store.reload();
    await settle();

    expect(store.error()).toBeUndefined();
    expect(service.listGroups).toHaveBeenCalledTimes(2);
  });

  it('reloads the snapshot when it failed', async () => {
    service.snapshots = () => Promise.reject(new DataError('network'));
    const store = await create();
    expect(store.error()).toBeInstanceOf(DataError);

    service.snapshots = () => Promise.resolve(groupSnapshot());
    store.reload();
    await settle();

    expect(store.error()).toBeUndefined();
    expect(service.snapshotCalls).toEqual(['g1/todos', 'g1/todos', 'g1/b2']);
  });
});

describe('pickSelection', () => {
  const query = (params: Record<string, string>) => ({
    get: (name: string) => params[name] ?? null,
    has: (name: string) => name in params,
    getAll: (name: string) => (name in params ? [params[name]] : []),
    keys: Object.keys(params),
  });

  it('asks for the whole class with «todos»', () => {
    expect(pickSelection(GROUPS, query({ grupo: 'g1', bloque: 'todos' }))).toEqual({
      group: GROUPS[0],
      blockId: null,
    });
  });

  it('asks for a block of the group', () => {
    expect(pickSelection(GROUPS, query({ grupo: 'g1', bloque: 'b1' }))?.blockId).toBe('b1');
  });

  it('leaves the block to pick without one or with one of another group', () => {
    expect(pickSelection(GROUPS, query({ grupo: 'g1', bloque: 'nope' }))?.blockId).toBeUndefined();
    expect(pickSelection(GROUPS, undefined)).toEqual({ group: GROUPS[0], blockId: undefined });
  });

  it('falls back to the first group when the one of the URL is unknown', () => {
    expect(pickSelection(GROUPS, query({ grupo: 'nope' }))?.group).toBe(GROUPS[0]);
  });

  it('follows the whole class of a group without blocks', () => {
    expect(pickSelection(GROUPS, query({ grupo: 'g2' }))).toEqual({
      group: GROUPS[1],
      blockId: null,
    });
  });

  it('has nothing to follow without groups', () => {
    expect(pickSelection([], undefined)).toBeUndefined();
  });
});
