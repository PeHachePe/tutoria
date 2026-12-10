import { ToolError } from '../../core/tools/app-tool';
import type { ClassBlock } from '../../data/exercise';
import { groupTitle } from '../../data/group-name';
import type { LiveGroup, LiveSnapshot } from '../../data/live-service';
import {
  blockTitle,
  type ContentLocale,
  exerciseText,
  subjectName,
} from '../../data/localized-text';
import { schoolYearOf } from '../../data/school-year';
import type { GroupHistory, StudentRecord, WorkStats } from '../../data/stats-service';
import { searchable } from '../../shared/searchable';
import { averageHints, isRepresentative, solvedPercent } from '../history/history-figures';
import { ATTENTION_ORDER, type AttentionReason } from '../live/live-attention';
import { liveRow } from '../live/live-row';
import { liveState } from '../live/live-state';
import {
  blockFigures,
  progressOf,
  studentPatterns,
  studentTrend,
} from '../student-record/student-figures';

/*
 * What the tools of the teacher give (7.4l, D-173): the figures their screens already show, in
 * words and numbers an agent reads without the screen. Pure, so they are tested apart.
 */

const MINUTE_MS = 60_000;

/** A word this short only matches a whole word: «a» is not the start of «Álvaro». */
const MIN_PREFIX_LENGTH = 3;

/** The options listed when several things match what the agent said. */
const MAX_OPTIONS = 8;

function wordsOf(text: string): string[] {
  return searchable(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * Whether every word of `query` is in `text`, without accents nor capitals: whole, or as the start
 * of a word once it has three letters («progra» finds «Programación»).
 */
export function matchesWords(text: string, query: string): boolean {
  const words = wordsOf(text);
  const wanted = wordsOf(query);
  return (
    wanted.length > 0 &&
    wanted.every((word) =>
      words.some(
        (each) => each === word || (word.length >= MIN_PREFIX_LENGTH && each.startsWith(word)),
      ),
    )
  );
}

export interface PickOptions<T> {
  readonly id: (item: T) => string;
  readonly text: (item: T) => string;
  /** What it is, in the errors: «block». */
  readonly what: string;
}

/**
 * The item an agent means: the one with that id, else the only one whose text has those words, else
 * the one named exactly. It explains what fails, so the agent can ask again.
 */
export function pickOne<T>(items: readonly T[], query: string, options: PickOptions<T>): T {
  const byId = items.find((item) => options.id(item) === query);
  if (byId) return byId;
  const matching = items.filter((item) => matchesWords(options.text(item), query));
  if (matching.length === 1) return matching[0];
  const exact = matching.find((item) => searchable(options.text(item)) === searchable(query));
  if (exact) return exact;
  if (!matching.length) throw new ToolError(`No ${options.what} matches «${query}»`);
  const names = matching.slice(0, MAX_OPTIONS).map(options.text).join(', ');
  throw new ToolError(`Several ${options.what}s match «${query}»: ${names}. Say which one.`);
}

/** «1.º DAW A · Programación básica», as the selectors of the teacher name a group. */
export function groupLabel(
  group: Pick<LiveGroup, 'name' | 'label' | 'subject'>,
  locale: ContentLocale,
): string {
  return groupTitle(group.name, subjectName(group.subject, locale).name, group.label);
}

/** What an agent searches a group by: its name, its subject and its year. */
export function groupSearchText(group: LiveGroup, locale: ContentLocale): string {
  return `${groupLabel(group, locale)} ${group.schoolYear}`;
}

export interface TeacherGroup {
  readonly id: string;
  readonly name: string;
  readonly schoolYear: string;
  readonly current: boolean;
  readonly examMode: boolean;
  readonly blocks: readonly {
    readonly id: string;
    readonly title: string;
    readonly visible: boolean;
  }[];
}

/** What `getTeacherGroups` gives: this year's groups, or every one with `includePast`. */
export function teacherGroupsOf(
  groups: readonly LiveGroup[],
  locale: ContentLocale,
  today: Date,
  includePast: boolean,
): TeacherGroup[] {
  const year = schoolYearOf(today);
  return groups
    .filter((group) => includePast || group.schoolYear === year)
    .map((group) => ({
      id: group.id,
      name: groupLabel(group, locale),
      schoolYear: group.schoolYear,
      current: group.schoolYear === year,
      examMode: group.examMode,
      blocks: group.blocks.map((block) => ({
        id: block.id,
        title: blockTitle(block, locale).title,
        visible: !block.isHidden,
      })),
    }));
}

/** Why a student needs the teacher, without the time it started, which `waitingMinutes` says. */
export type StuckReason = DistributiveOmit<AttentionReason, 'since'>;

type DistributiveOmit<T, Key extends PropertyKey> = T extends unknown ? Omit<T, Key> : never;

export interface StuckStudent {
  readonly student: string;
  readonly studentId: string;
  readonly exercise: string;
  readonly block: string;
  readonly reason: StuckReason;
  readonly waitingMinutes: number;
  readonly attemptId: string;
}

export interface StuckGroup {
  readonly group: string;
  readonly groupId: string;
  readonly students: readonly StuckStudent[];
}

/**
 * Who needs the teacher in a group (`getStuckStudents`), as the queue of the live panel orders
 * them: by reason and, within one, who has waited longest first. The panel hides those the teacher
 * attended, which it keeps in its tab; a tool does not know them.
 */
export function stuckOf(
  group: LiveGroup,
  snapshot: LiveSnapshot,
  now: number,
  locale: ContentLocale,
): StuckGroup {
  const state = liveState(snapshot);
  const blocks = new Map<string, ClassBlock>(group.blocks.map((block) => [block.id, block]));
  const students = [...state.students.values()]
    .map((activity) => liveRow(activity, state.exercises, now))
    .flatMap((row) => {
      const { reason, attempt, exercise } = row;
      // A reason only comes with an attempt at an exercise of the group (liveRow)
      if (!reason || !attempt || !exercise) return [];
      return [{ row, reason, attempt, exercise }];
    })
    .sort(
      (a, b) =>
        ATTENTION_ORDER.indexOf(a.reason.kind) - ATTENTION_ORDER.indexOf(b.reason.kind) ||
        a.reason.since - b.reason.since,
    )
    .map(({ row, reason, attempt, exercise }): StuckStudent => {
      const { since, ...rest } = reason;
      const block = blocks.get(exercise.blockId);
      return {
        student: row.student.name,
        studentId: row.student.id,
        exercise: exerciseText(exercise.exercise, locale).title,
        block: block ? blockTitle(block, locale).title : '',
        reason: rest,
        waitingMinutes: Math.round((now - since) / MINUTE_MS),
        attemptId: attempt.id,
      };
    });
  return { group: groupLabel(group, locale), groupId: group.id, students };
}

/** Minutes, rounded, from the seconds of a median; null without any. */
function minutes(seconds: number | null): number | null {
  return seconds === null ? null : Math.round(seconds / 60);
}

/** One decimal, as the history writes it. */
function oneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

const names = (stats: WorkStats) => stats.stuck.map((student) => student.name);

export interface ExerciseProgress {
  readonly title: string;
  readonly activeStudents: number;
  readonly solved: number;
  readonly hintsPerExercise: number;
  readonly medianMinutes: number | null;
  readonly stuck: readonly string[];
}

export interface DeadlineProgress {
  readonly dueAt: string;
  readonly exercises: number;
  readonly onTime: number;
  readonly late: number;
  readonly missing: readonly { readonly student: string; readonly pending: number }[];
}

export interface BlockProgress {
  readonly id: string;
  readonly title: string;
  readonly visible: boolean;
  readonly activeStudents: number;
  /** At least half the class worked on it: its figures read the trend (D-073). */
  readonly representative: boolean;
  readonly solvedPercent: number;
  readonly hintsPerExercise: number;
  readonly medianMinutes: number | null;
  readonly stuck: readonly string[];
  /** Only when one block is asked for. */
  readonly exercises?: readonly ExerciseProgress[];
  readonly deadlines?: readonly DeadlineProgress[];
}

export interface GroupProgress {
  readonly group: string;
  readonly students: number;
  readonly blocks: readonly BlockProgress[];
}

/**
 * How a group is doing (`getBlockProgress`), as the history counts it: every block in short or, with
 * `blockId`, that one with its exercises and its due dates.
 */
export function blockProgressOf(
  group: string,
  history: GroupHistory,
  locale: ContentLocale,
  blockId?: string,
): GroupProgress {
  const blocks = history.blocks
    .filter((stats) => !blockId || stats.block.id === blockId)
    .map((stats): BlockProgress => {
      const summary: BlockProgress = {
        id: stats.block.id,
        title: blockTitle(stats.block, locale).title,
        visible: !stats.block.isHidden,
        activeStudents: stats.activeStudents,
        representative: isRepresentative(stats, history.students),
        solvedPercent: solvedPercent(stats, history.students),
        hintsPerExercise: oneDecimal(averageHints(stats)),
        medianMinutes: minutes(stats.medianSeconds),
        stuck: names(stats),
      };
      if (!blockId) return summary;
      return {
        ...summary,
        exercises: stats.exercises.map((exercise) => ({
          title: exerciseText(exercise.exercise, locale).title,
          activeStudents: exercise.activeStudents,
          solved: exercise.solved,
          hintsPerExercise: oneDecimal(averageHints(exercise)),
          medianMinutes: minutes(exercise.medianSeconds),
          stuck: names(exercise),
        })),
        deadlines: history.deadlines
          .filter((deadline) => deadline.blockId === stats.block.id)
          .map((deadline) => ({
            dueAt: deadline.dueAt,
            exercises: deadline.assignments,
            onTime: deadline.onTime,
            late: deadline.late,
            missing: deadline.missing.map(({ student, pending }) => ({
              student: student.name,
              pending,
            })),
          })),
      };
    });
  return { group, students: history.students, blocks };
}

/**
 * What the page of a student shows of them (`getStudentSummary`), in each group of the teacher:
 * facts of how they work, never a verdict (2.8, D-054).
 */
export function studentSummaryOf(record: StudentRecord, locale: ContentLocale) {
  return {
    student: record.student.name,
    studentId: record.student.id,
    groups: record.groups.map((group) => {
      const { total, solved, counts } = progressOf(group);
      const trend = studentTrend(group.blocks);
      return {
        group: groupLabel(group, locale),
        groupId: group.id,
        schoolYear: group.schoolYear,
        lastWorkedAt: group.lastAt,
        exercises: {
          total,
          solved,
          submitted: counts.submitted,
          passed: counts.passed,
          failing: counts.tests_failed,
          inProgress: counts.in_progress,
          notStarted: counts.not_started,
        },
        hintTrend: trend && {
          kind: trend.kind,
          first: oneDecimal(trend.first),
          last: oneDecimal(trend.last),
        },
        patterns: studentPatterns(group).map(({ kind, exercises }) => ({
          kind,
          exercises: exercises.map(({ exercise }) => exerciseText(exercise, locale).title),
        })),
        blocks: group.blocks.map((block) => {
          const figures = blockFigures(block);
          return {
            title: blockTitle(block.block, locale).title,
            exercises: figures.exercises,
            started: figures.started,
            solved: figures.solved,
            hints: figures.hints,
            runs: figures.runs,
          };
        }),
      };
    }),
  };
}
