import { longestFailureStreak } from '../shared/is-stuck';
import type { Attempt } from './attempt';
import { countedAttempt } from './attempt-progress';
import type { ClassBlock, Exercise } from './exercise';
import { compareGroups } from './group-name';
import type { LiveStudent } from './live-service';
import type { ProcessEvent } from './process-event';
import type {
  StudentAttemptRecord,
  StudentBlockRecord,
  StudentExerciseRecord,
  StudentGroupRecord,
  StudentRecord,
} from './stats-service';
import type { Subject } from './subject';
import type { HintLevel, TutorInteraction } from './tutor';

/** An assignment of a group with its exercise, as both data services read it. */
export interface StudentAssignmentSource {
  readonly id: string;
  readonly blockId: string;
  readonly position: number;
  readonly isHidden: boolean;
  readonly dueAt: string | null;
  /** With its thresholds, which say when the student got stuck (2.7). */
  readonly exercise: Exercise;
}

/** A group of the user the student is enrolled in, with its blocks and assignments in any order. */
export interface StudentGroupSource {
  readonly id: string;
  readonly name: string;
  readonly label: string | null;
  readonly schoolYear: string;
  readonly subject: Subject;
  readonly blocks: readonly ClassBlock[];
  readonly assignments: readonly StudentAssignmentSource[];
}

/** An attempt of the student, with what the record reads of it. */
export type StudentAttemptSource = Pick<
  Attempt,
  'id' | 'assignmentId' | 'number' | 'status' | 'startedAt' | 'updatedAt' | 'finishedAt'
>;

/** What an answer of the tutor says of itself here: who it was for and what the student said of it. */
export type StudentInteractionSource = Pick<TutorInteraction, 'attemptId' | 'helpful'>;

/** What the user can read of a student: the mock tables or what the row level security lets through. */
export interface StudentRecordSource {
  readonly student: LiveStudent;
  readonly groups: readonly StudentGroupSource[];
  /** Their attempts at assignments of those groups, practice included, in any order. */
  readonly attempts: readonly StudentAttemptSource[];
  /** The events of those attempts, in any order. */
  readonly events: readonly ProcessEvent[];
  /** The answers of the tutor in those attempts, for «¿Te ha ayudado?» (7.4i4); in any order. */
  readonly interactions: readonly StudentInteractionSource[];
  /** When it is read: a block opens on its date (4.3d). */
  readonly now: string;
}

/**
 * The student page (ficha 14, 7.4j) over what the user can read, with the rules of the history
 * (D-046, D-073), so both pages give the same figures: of each assignment, the attempt that counts
 * and its process; an assignment counts if the student sees it now or worked on it. Both data
 * services build it so.
 */
export function studentRecordOf(source: StudentRecordSource): StudentRecord {
  // Both services read only the attempts at an assignment: those of the free practice are not here
  const attempts = groupBy(source.attempts, (attempt) => attempt.assignmentId as string);
  const events = groupBy(source.events, (event) => event.attemptId);
  const interactions = groupBy(source.interactions, (interaction) => interaction.attemptId);
  return {
    student: source.student,
    groups: source.groups
      .map((group) => groupRecord(group, attempts, events, interactions, source.now))
      .sort(compareGroups),
  };
}

function groupRecord(
  group: StudentGroupSource,
  attempts: ReadonlyMap<string, StudentAttemptSource[]>,
  events: ReadonlyMap<string, ProcessEvent[]>,
  interactions: ReadonlyMap<string, StudentInteractionSource[]>,
  now: string,
): StudentGroupRecord {
  const blocks = [...group.blocks].sort((a, b) => a.position - b.position);
  const visible = (assignment: StudentAssignmentSource, block: ClassBlock) =>
    !assignment.isHidden && !block.isHidden && (block.opensAt === null || block.opensAt <= now);
  const records = blocks
    .map((block): StudentBlockRecord => {
      const exercises = group.assignments
        .filter((assignment) => assignment.blockId === block.id)
        .filter((assignment) => visible(assignment, block) || attempts.has(assignment.id))
        .sort((a, b) => a.position - b.position)
        .map((assignment) =>
          exerciseRecord(assignment, attempts.get(assignment.id) ?? [], events, interactions),
        );
      return { block, exercises };
    })
    .filter(({ exercises }) => exercises.length > 0);
  const changed = group.assignments
    .flatMap((assignment) => attempts.get(assignment.id) ?? [])
    .map((attempt) => attempt.updatedAt)
    .sort();
  return {
    id: group.id,
    name: group.name,
    label: group.label,
    schoolYear: group.schoolYear,
    subject: group.subject,
    blocks: records,
    lastAt: changed.at(-1) ?? null,
  };
}

function exerciseRecord(
  assignment: StudentAssignmentSource,
  attempts: readonly StudentAttemptSource[],
  events: ReadonlyMap<string, ProcessEvent[]>,
  interactions: ReadonlyMap<string, StudentInteractionSource[]>,
): StudentExerciseRecord {
  const counted = countedAttempt(attempts);
  return {
    assignmentId: assignment.id,
    exercise: assignment.exercise,
    dueAt: assignment.dueAt,
    attempt: counted
      ? attemptRecord(
          counted,
          events.get(counted.id) ?? [],
          interactions.get(counted.id) ?? [],
          assignment.exercise,
        )
      : null,
    repetitions: counted ? attempts.filter((attempt) => attempt.number > counted.number).length : 0,
  };
}

function attemptRecord(
  attempt: StudentAttemptSource,
  events: readonly ProcessEvent[],
  interactions: readonly StudentInteractionSource[],
  exercise: Exercise,
): StudentAttemptRecord {
  const levels: HintLevel[] = [];
  let runs = 0;
  let pastedChars = 0;
  let helpRequests = 0;
  let absences = 0;
  let awayMs = 0;
  for (const event of events) {
    if (event.type === 'run') runs++;
    else if (event.type === 'hint_requested') levels.push(event.detail.level);
    else if (event.type === 'paste') pastedChars += event.detail.length;
    else if (event.type === 'help_requested') helpRequests++;
    else if (event.type === 'focus_gained') {
      absences++;
      awayMs += event.detail.awayMs;
    }
  }
  return {
    id: attempt.id,
    status: attempt.status,
    startedAt: attempt.startedAt,
    updatedAt: attempt.updatedAt,
    finishedAt: attempt.finishedAt,
    runs,
    hints: levels.length,
    unhelpful: interactions.filter((interaction) => interaction.helpful === false).length,
    hintLevel: levels.length ? (Math.max(...levels) as HintLevel) : null,
    stuck: longestFailureStreak(events) >= exercise.maxRepeatedFailures,
    pastedChars,
    helpRequests,
    absences,
    awayMs,
  };
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): ReadonlyMap<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  }
  return groups;
}
