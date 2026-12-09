import type { AttemptStatus } from '../../data/attempt';
import type {
  StudentBlockRecord,
  StudentExerciseRecord,
  StudentGroupRecord,
} from '../../data/stats-service';
import { MAX_HINT_LEVEL } from '../../data/tutor';
import { TREND_TOLERANCE } from '../history/hint-trend';
import { FEW_RUNS, LARGE_PASTE_CHARS } from '../live/live-patterns';

const SOLVED: ReadonlySet<AttemptStatus> = new Set(['passed', 'submitted']);

/** What a student did in a block: raw counts of the attempts that count, as the history (D-046). */
export interface BlockFigures {
  /** Exercises that count for the student. */
  readonly exercises: number;
  readonly started: number;
  /** Passed or submitted. */
  readonly solved: number;
  readonly hints: number;
  readonly runs: number;
  /** When they opened the first one; null with none started. */
  readonly firstAt: string | null;
  /** When one last changed; null with none started. */
  readonly lastAt: string | null;
}

export function blockFigures({ exercises }: StudentBlockRecord): BlockFigures {
  const attempts = exercises.flatMap(({ attempt }) => (attempt ? [attempt] : []));
  return {
    exercises: exercises.length,
    started: attempts.length,
    solved: attempts.filter(({ status }) => SOLVED.has(status)).length,
    hints: attempts.reduce((total, { hints }) => total + hints, 0),
    runs: attempts.reduce((total, { runs }) => total + runs, 0),
    firstAt: attempts.map(({ startedAt }) => startedAt).sort()[0] ?? null,
    lastAt:
      attempts
        .map(({ updatedAt }) => updatedAt)
        .sort()
        .at(-1) ?? null,
  };
}

/** Hints per exercise started, as the history reads a block; 0 with none started. */
export function hintsPerExercise(figures: BlockFigures): number {
  return figures.started ? figures.hints / figures.started : 0;
}

/** How the exercises of a group are, by the status of the attempt that counts of each. */
export interface StudentProgressCounts {
  readonly total: number;
  /** Passed or submitted. */
  readonly solved: number;
  readonly counts: Readonly<Record<AttemptStatus, number>>;
}

export function progressOf(group: StudentGroupRecord): StudentProgressCounts {
  const counts: Record<AttemptStatus, number> = {
    submitted: 0,
    passed: 0,
    tests_failed: 0,
    in_progress: 0,
    not_started: 0,
  };
  const exercises = group.blocks.flatMap((block) => block.exercises);
  for (const { attempt } of exercises) {
    counts[attempt?.status ?? 'not_started']++;
  }
  return { total: exercises.length, solved: counts.submitted + counts.passed, counts };
}

/** How the hints of a student go, from the first block they started to the last (ficha 14). */
export interface StudentTrend {
  readonly kind: 'falling' | 'rising' | 'steady';
  /** Hints per exercise of the first block started. */
  readonly first: number;
  /** Hints per exercise of the last block started. */
  readonly last: number;
}

/**
 * Compares the first and the last block the student started, in order, with the tolerance of the
 * history; null with fewer than two. Nothing compares them with the class (D-054).
 */
export function studentTrend(blocks: readonly StudentBlockRecord[]): StudentTrend | null {
  const started = blocks.map(blockFigures).filter(({ started }) => started > 0);
  if (started.length < 2) return null;
  const first = hintsPerExercise(started[0]);
  const last = hintsPerExercise(started[started.length - 1]);
  const change = last - first;
  const kind =
    change < -TREND_TOLERANCE ? 'falling' : change > TREND_TOLERANCE ? 'rising' : 'steady';
  return { kind, first, last };
}

/**
 * Something of how the student works, said as a fact with its exercises and never as a verdict
 * (2.8, D-054), in the terms of the live panel. The time out of the window is left out: added up in
 * the page of a person, it would read as watching them.
 */
export type StudentPatternKind =
  /** Failed one same test as many runs in a row as the exercise allows. */
  | 'stuck'
  /** Submitted after bringing a lot of text from outside, with few runs. */
  | 'paste_submit'
  /** Asked for the last hint, the one closest to the solution. */
  | 'top_hint'
  /** Said of an answer of the tutor that it did not help them («¿Te ha ayudado?», 7.4i4). */
  | 'unhelpful'
  /** Called the teacher from the workspace. */
  | 'help'
  /** Did the exercise again after submitting it. */
  | 'practice';

export interface StudentPattern {
  readonly kind: StudentPatternKind;
  /** In the order of the blocks. */
  readonly exercises: readonly StudentExerciseRecord[];
}

const PATTERN_TESTS: readonly (readonly [
  StudentPatternKind,
  (e: StudentExerciseRecord) => boolean,
])[] = [
  ['stuck', ({ attempt }) => attempt?.stuck === true],
  [
    'paste_submit',
    ({ attempt }) =>
      attempt?.status === 'submitted' &&
      attempt.pastedChars >= LARGE_PASTE_CHARS &&
      attempt.runs <= FEW_RUNS,
  ],
  ['top_hint', ({ attempt }) => attempt?.hintLevel === MAX_HINT_LEVEL],
  ['unhelpful', ({ attempt }) => (attempt?.unhelpful ?? 0) > 0],
  ['help', ({ attempt }) => (attempt?.helpRequests ?? 0) > 0],
  ['practice', ({ repetitions }) => repetitions > 0],
];

/** What stands out of a student in a group, in this order, each with its exercises. */
export function studentPatterns(group: StudentGroupRecord): StudentPattern[] {
  const exercises = group.blocks.flatMap((block) => block.exercises);
  return PATTERN_TESTS.map(([kind, test]) => ({ kind, exercises: exercises.filter(test) })).filter(
    ({ exercises }) => exercises.length > 0,
  );
}
