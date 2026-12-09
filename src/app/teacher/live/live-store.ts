import { computed, DestroyRef, inject, resource, Service, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, type ParamMap } from '@angular/router';

import { TEACHER_ALL_BLOCKS, TEACHER_PARAMS } from '../../core/app-paths';
import type { AttemptHistory } from '../../data/attempt';
import { GroupService } from '../../data/group-service';
import { type LiveGroup, LiveService, type LiveUpdate } from '../../data/live-service';
import { schoolYearOf } from '../../data/school-year';
import { activityByMinute, LIVE_ACTIVITY_MINUTES } from './activity-by-minute';
import { classStrip } from './class-strip';
import { defaultBlock } from './default-block';
import { type AttentionReason, ATTENTION_ORDER } from './live-attention';
import { liveFigures } from './live-figures';
import { exerciseOverview } from './live-overview';
import { liveRow, type LiveRow } from './live-row';
import {
  applyLiveUpdate,
  liveState,
  type LiveState,
  missingHistories,
  type StudentActivity,
  withAttemptHistory,
} from './live-state';
import { rhythmReading } from './rhythm-reading';

/** How often the clock of the panel moves: the same as the check of the proactive tutor (2.7). */
export const LIVE_CLOCK_MS = 15_000;

/**
 * How long `listening()` waits at most: the groups may fail or never arrive, and the detail of an
 * attempt then loads as it did before (D-103), rather than waiting forever.
 */
export const LIVE_LISTEN_TIMEOUT_MS = 5_000;

/**
 * Who the teacher attended and when, in sessionStorage (D-054): a reload keeps the queue as it was,
 * and closing the tab forgets it, as a session of class.
 */
export const ATTENDED_STORAGE_KEY = 'tutoria.live-attended';

/** What sessionStorage keeps of who was attended, or nothing when it cannot read it. */
function readAttended(): ReadonlyMap<string, number> {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(ATTENDED_STORAGE_KEY) ?? '{}');
    if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return new Map();
    const entries = Object.entries(saved);
    return entries.every(([, at]) => typeof at === 'number')
      ? new Map(entries as [string, number][])
      : new Map();
  } catch {
    return new Map();
  }
}

/** Someone waiting for the store to hear a group, with what ends the wait. */
interface GroupListener {
  readonly groupId: string;
  readonly heard: () => void;
}

/** A row of the queue: always with the reason that brought the student there. */
export type QueuedRow = LiveRow & { readonly reason: AttentionReason };

/** What the panel shows: `blockId` null is the whole class. */
export interface LiveSelection {
  readonly group: LiveGroup;
  readonly blockId: string | null;
}

/** What the URL asks for: `blockId` undefined when it names no block and the store picks one. */
export interface LiveRequest {
  readonly group: LiveGroup;
  readonly blockId: string | null | undefined;
}

/** What the store loads: the state of the group and the block it shows, picked or asked for. */
interface LoadedState {
  readonly state: LiveState;
  readonly blockId: string | null;
}

/**
 * A load of a snapshot and what it reads after it (4.1d): when it started, which decides whether an
 * attempt that enters with a change has a history it lacks, and the attempts it read whole (null) or
 * is reading, with the changes that wait for them.
 */
interface Load {
  readonly generation: number;
  readonly since: number;
  readonly reads: Map<string, LiveUpdate[] | null>;
}

/** A group nobody has loaded yet: no exercises and no students. */
const EMPTY_STATE: LiveState = { exercises: [], students: new Map() };

/**
 * Live state of a group (RF-11, D-068), shared by the panel and the attempt detail (4.2): provided
 * in the parent route `en-vivo`. It reads the group and the block of the URL, loads their snapshot
 * with `resource()` and applies each live change without mutating it (4.5). The changes that arrive
 * while the snapshot loads are kept and applied after it, so none is lost.
 *
 * The queue and the rows are always of the whole group; the block only decides what «Dónde está la
 * clase» shows. Without a block in the URL, the store picks one when it opens (`defaultBlock()`)
 * and keeps it in the value of its resource, not in the URL: no navigation inside the store, and a
 * single source of truth.
 */
@Service({ autoProvided: false })
export class LiveStore {
  private readonly live = inject(LiveService);
  private readonly groupService = inject(GroupService);
  private readonly nowState = signal(Date.now());
  /** When the teacher marked each student as attended; a newer reason brings them back. */
  private readonly attendedState = signal(readAttended());
  private stopWatching: () => void = () => undefined;
  /** Each load of a snapshot; a change for an older one is ignored. */
  private generation = 0;
  /** The group whose changes already arrive (its watch is ready); null while none does. */
  private listeningTo: string | null = null;
  private readonly groupListeners = new Set<GroupListener>();

  /** The query parameters, from the root route: the store lives outside the components. */
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);

  /**
   * Only those of the current year (5.2e): a class of another year has no session today, and its
   * work is in the history.
   */
  private readonly groupsResource = resource({
    loader: async () => {
      const year = schoolYearOf(new Date());
      return (await this.live.listGroups()).filter(({ schoolYear }) => schoolYear === year);
    },
    defaultValue: [],
  });

  readonly groups = this.groupsResource.value.asReadonly();
  readonly now = this.nowState.asReadonly();

  /** The group and the block of the URL or, without a group, the first one. */
  private readonly request = computed<LiveRequest | undefined>(
    () => pickSelection(this.groups(), this.query()),
    { equal: (a, b) => a?.group.id === b?.group.id && a?.blockId === b?.blockId },
  );

  /** The group followed, as soon as the groups load. */
  readonly group = computed(() => this.request()?.group);
  /** Its blocks in order, hidden ones included. */
  readonly blocks = computed(() => this.group()?.blocks ?? []);
  /**
   * Whether the tutor of the group is off for an exam (D-150). From the list, not from `group()`,
   * which keeps the group it chose while the same one stays chosen.
   */
  readonly examMode = computed(
    () => this.groups().find(({ id }) => id === this.group()?.id)?.examMode ?? false,
  );

  private readonly stateResource = resource({
    params: () => this.request(),
    loader: async ({ params: { group, blockId }, abortSignal }): Promise<LoadedState> => {
      this.stopWatching();
      // Before the snapshot: an attempt started later is in it or arrives whole, live
      const load: Load = { generation: ++this.generation, since: Date.now(), reads: new Map() };
      const { generation } = load;
      const arrived: LiveUpdate[] = [];
      let pending: LiveUpdate[] | null = arrived;
      const watch = this.live.watch(group.id, (update) => {
        if (generation !== this.generation) return;
        if (pending) {
          pending.push(update);
        } else {
          this.nowState.set(Date.now());
          this.receive(load, update);
        }
      });
      this.stopWatching = watch.stop;
      this.listeningTo = null;
      // Read before Realtime listens, a change in between would never arrive (D-103)
      await watch.ready;
      // Left behind (another group or block): the resource discards it, so it reads nothing more
      abortSignal.throwIfAborted();
      if (generation === this.generation) this.heard(group.id);
      let snapshot = await this.live.snapshot(group.id, blockId ?? null);
      let shown = blockId ?? null;
      if (blockId === undefined) {
        // Who works now and where decide the block: a second read only when one is picked
        shown = defaultBlock(rowsOf(liveState(snapshot), Date.now()), group);
        if (shown !== null) {
          snapshot = await this.live.snapshot(group.id, shown);
        }
      }
      let state = liveState(snapshot);
      // What arrived meanwhile of an attempt it lacks waits for its history, read before showing:
      // a read here cannot end before the resource takes its value, which would discard it
      const toRead = () => missingHistories(state, arrived, load.since).filter(isNew(load));
      for (let attemptIds = toRead(); attemptIds.length > 0; attemptIds = toRead()) {
        for (const attemptId of attemptIds) load.reads.set(attemptId, null);
        const read = await Promise.allSettled(attemptIds.map((id) => this.live.attemptDetail(id)));
        abortSignal.throwIfAborted();
        state = read.reduce(
          (current, result) =>
            result.status === 'fulfilled' ? withAttemptHistory(current, result.value) : current,
          state,
        );
      }
      state = arrived.reduce(applyLiveUpdate, state);
      // The resource takes the value in this same task: later changes come in other tasks
      pending = null;
      return { state, blockId: shown };
    },
  });

  /** The state, or undefined while it loads or after it failed: reading a failed value throws. */
  private readonly state = computed(() =>
    this.stateResource.hasValue() ? this.stateResource.value().state : undefined,
  );

  /**
   * The group and the block shown: the block of the URL or, without it, the one picked, undefined
   * while it is being picked.
   */
  readonly selection = computed<LiveSelection | undefined>(
    () => {
      const request = this.request();
      if (!request) return undefined;
      if (request.blockId !== undefined) {
        return { group: request.group, blockId: request.blockId };
      }
      return this.stateResource.hasValue()
        ? { group: request.group, blockId: this.stateResource.value().blockId }
        : undefined;
    },
    { equal: (a, b) => a?.group.id === b?.group.id && a?.blockId === b?.blockId },
  );

  /** Every exercise of the group, by block and position. */
  readonly exercises = computed(() => this.state()?.exercises ?? []);

  /** The exercises of the block shown; all of them with the whole class. */
  readonly blockExercises = computed(() => {
    const blockId = this.selection()?.blockId ?? null;
    return blockId === null
      ? this.exercises()
      : this.exercises().filter((exercise) => exercise.blockId === blockId);
  });

  /** Groups or snapshot loading, for the skeletons. */
  readonly isLoading = computed(
    () => this.groupsResource.isLoading() || this.stateResource.isLoading(),
  );
  readonly error = computed(() => this.groupsResource.error() ?? this.stateResource.error());
  /** The groups loaded and there are none: an empty state rather than a table. */
  readonly hasNoGroups = computed(
    () => this.groupsResource.status() === 'resolved' && this.groups().length === 0,
  );

  /** A row per student of the group, in the order of the snapshot (by name). */
  readonly rows = computed<LiveRow[]>(() => rowsOf(this.state() ?? EMPTY_STATE, this.nowState()));

  /**
   * Who to help now (D-068): the students with a reason the teacher has not attended since it
   * appeared, by `ATTENTION_ORDER` and then as a queue of raised hands.
   */
  readonly queue = computed(() => {
    const attended = this.attendedState();
    return this.rows()
      .flatMap((row): QueuedRow[] => {
        const { reason } = row;
        return reason && reason.since > (attended.get(row.student.id) ?? 0)
          ? [{ ...row, reason }]
          : [];
      })
      .sort(
        (a, b) =>
          ATTENTION_ORDER.indexOf(a.reason.kind) - ATTENTION_ORDER.indexOf(b.reason.kind) ||
          a.reason.since - b.reason.since,
      );
  });

  /** The figures of the header, which are also the filters of the table. */
  readonly figures = computed(() =>
    liveFigures(
      this.state() ?? EMPTY_STATE,
      this.rows(),
      this.selection()?.blockId ?? null,
      this.queue().length,
      this.nowState(),
    ),
  );

  /** «Dónde está la clase»: the block, or the exercises in progress of the whole class. */
  readonly overview = computed(() =>
    exerciseOverview(
      this.state() ?? EMPTY_STATE,
      this.rows(),
      this.selection()?.blockId ?? null,
      this.nowState(),
    ),
  );

  /** Where each student is in the block shown (D-070); null with the whole class. */
  readonly strip = computed(() =>
    this.selection()?.blockId
      ? classStrip(this.rows(), this.blockExercises(), this.figures().inClass)
      : null,
  );

  /**
   * Runs and hints of the class minute by minute (4.1b): the last `LIVE_ACTIVITY_MINUTES` complete
   * ones and the current one, which the chart and its reading leave out until it ends.
   */
  readonly activity = computed(() => {
    const state = this.state();
    return state ? activityByMinute(state, this.nowState(), LIVE_ACTIVITY_MINUTES + 1) : [];
  });

  /** The sentence that reads the rhythm of the class, or null without activity. */
  readonly rhythm = computed(() => rhythmReading(this.activity()));

  /**
   * What the group knows of an attempt, live: the activity of its student (their attempts, events
   * and tutor interactions), or undefined if the attempt is not in the snapshot.
   */
  activityOf(attemptId: string): StudentActivity | undefined {
    const state = this.state();
    return state
      ? [...state.students.values()].find(({ attempts }) =>
          attempts.some((a) => a.id === attemptId),
        )
      : undefined;
  }

  /** The row of the queue that leads to this attempt, if its student waits for the teacher. */
  queuedFor(attemptId: string): QueuedRow | undefined {
    return this.queue().find((row) => row.attempt?.id === attemptId);
  }

  constructor() {
    const clock = setInterval(() => this.nowState.set(Date.now()), LIVE_CLOCK_MS);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(clock);
      this.stopWatching();
    });
  }

  /**
   * Resolves once the changes of the group arrive (D-103), so what is read after it misses none:
   * the detail of an attempt waits for it (7.2e). At once if the store already hears it or will
   * never watch it, as a group of another year; at most after `LIVE_LISTEN_TIMEOUT_MS`.
   */
  listening(groupId: string): Promise<void> {
    if (this.listeningTo === groupId || this.neverWatches(groupId)) return Promise.resolve();
    return new Promise((resolve) => {
      const listener: GroupListener = {
        groupId,
        heard: () => {
          clearTimeout(timeout);
          this.groupListeners.delete(listener);
          resolve();
        },
      };
      const timeout = setTimeout(listener.heard, LIVE_LISTEN_TIMEOUT_MS);
      this.groupListeners.add(listener);
    });
  }

  /** The teacher went to the student: out of the queue until a new reason appears. */
  attend(studentId: string): void {
    this.saveAttended(new Map(this.attendedState()).set(studentId, Date.now()));
  }

  /** «Deshacer» of `attend()`: back in the queue with the reason that brought them there. */
  unattend(studentId: string): void {
    const attended = new Map(this.attendedState());
    attended.delete(studentId);
    this.saveAttended(attended);
  }

  private saveAttended(attended: ReadonlyMap<string, number>): void {
    this.attendedState.set(attended);
    sessionStorage.setItem(ATTENDED_STORAGE_KEY, JSON.stringify(Object.fromEntries(attended)));
  }

  /**
   * A live change once the snapshot is shown. One of an attempt it lacks (4.1d) waits, with those
   * that follow it, for the history of the attempt; the rest apply at once.
   */
  private receive(load: Load, update: LiveUpdate): void {
    const attemptId = attemptIdOf(update);
    const waiting = load.reads.get(attemptId);
    if (waiting) {
      waiting.push(update);
      return;
    }
    const state = this.state();
    const missing = state && missingHistories(state, [update], load.since).find(isNew(load));
    if (missing) {
      void this.readHistory(load, missing, [update]);
    } else {
      this.stateResource.update((loaded) => loaded && withUpdate(loaded, update));
    }
  }

  /**
   * Reads an attempt whole and applies it with the changes that waited for it. Read only once: one
   * of another group (an administrator hears them all), hidden by the RLS or that failed leaves what
   * waited to apply as before (D-159).
   */
  private async readHistory(load: Load, attemptId: string, waiting: LiveUpdate[]): Promise<void> {
    load.reads.set(attemptId, waiting);
    const history = await this.live.attemptDetail(attemptId).catch(() => null);
    if (load.generation !== this.generation) return;
    load.reads.set(attemptId, null);
    this.stateResource.update((loaded) => loaded && withHistory(loaded, history, waiting));
  }

  /** The changes of the group arrive: whoever waited for it, or for a group never watched, goes on. */
  private heard(groupId: string): void {
    this.listeningTo = groupId;
    for (const listener of this.groupListeners) {
      if (listener.groupId === groupId || this.neverWatches(listener.groupId)) listener.heard();
    }
  }

  /** The groups arrived and that one is not among them: no URL makes the store watch it. */
  private neverWatches(groupId: string): boolean {
    return (
      this.groupsResource.status() === 'resolved' && !this.groups().some(({ id }) => id === groupId)
    );
  }

  /**
   * Switches the tutor of the group followed off for an exam, or on again (D-150): at once on the
   * screen, and back as it was if the change fails, which it throws.
   */
  async setExamMode(on: boolean): Promise<void> {
    const groupId = this.group()?.id;
    if (!groupId) return;
    const mark = (examMode: boolean) =>
      this.groupsResource.value.update((groups) =>
        groups.map((group) => (group.id === groupId ? { ...group, examMode } : group)),
      );
    mark(on);
    try {
      await this.groupService.setExamMode(groupId, on);
    } catch (error) {
      mark(!on);
      throw error;
    }
  }

  /** Loads again what failed: the groups or the snapshot. */
  reload(): void {
    if (this.groupsResource.error()) {
      this.groupsResource.reload();
    } else {
      this.stateResource.reload();
    }
  }
}

/**
 * What the URL asks for, or undefined without groups: its group (the first one if it names none
 * or an unknown one) and its block. `todos`, or a group without blocks, is the whole class (null);
 * a block of the group, that one; anything else, undefined: the store picks.
 */
export function pickSelection(
  groups: readonly LiveGroup[],
  query: ParamMap | undefined,
): LiveRequest | undefined {
  const groupId = query?.get(TEACHER_PARAMS.group);
  const group = groups.find((candidate) => candidate.id === groupId) ?? groups[0];
  if (!group) return undefined;
  const blockId = query?.get(TEACHER_PARAMS.block);
  if (blockId === TEACHER_ALL_BLOCKS || group.blocks.length === 0) {
    return { group, blockId: null };
  }
  const block = group.blocks.find((candidate) => candidate.id === blockId);
  return { group, blockId: block?.id };
}

/** A row per student of a state, at `now`. */
function rowsOf(state: LiveState, now: number): LiveRow[] {
  return [...state.students.values()].map((activity) => liveRow(activity, state.exercises, now));
}

/** The loaded state after a live change: the very same if the change concerns nothing of it. */
function withUpdate(loaded: LoadedState, update: LiveUpdate): LoadedState {
  return withState(loaded, applyLiveUpdate(loaded.state, update));
}

/** The loaded state with an attempt read whole, if it could, and the changes that waited for it. */
function withHistory(
  loaded: LoadedState,
  history: AttemptHistory | null,
  updates: readonly LiveUpdate[],
): LoadedState {
  const read = history ? withAttemptHistory(loaded.state, history) : loaded.state;
  return withState(loaded, updates.reduce(applyLiveUpdate, read));
}

function withState(loaded: LoadedState, state: LiveState): LoadedState {
  return state === loaded.state ? loaded : { ...loaded, state };
}

/** The attempt a live change is about. */
function attemptIdOf(update: LiveUpdate): string {
  switch (update.type) {
    case 'attempt':
      return update.attempt.id;
    case 'event':
      return update.event.attemptId;
    case 'interaction':
      return update.interaction.attemptId;
  }
}

/** Whether a load has not read, nor is reading, an attempt yet. */
function isNew(load: Load): (attemptId: string) => boolean {
  return (attemptId) => !load.reads.has(attemptId);
}
