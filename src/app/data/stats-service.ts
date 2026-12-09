import type { StoredAttemptStatus } from './attempt';
import type { ClassBlock } from './exercise';
import type { LiveStudent } from './live-service';
import type { TranslatableExercise } from './localized-text';
import type { Subject } from './subject';
import type { HintLevel } from './tutor';

/** Hours before a due date that count as its last ones (D-054, D-073). */
export const DEADLINE_LAST_HOURS = 24;

/**
 * What a group did, in raw counts: the screen works out means and shares. Only the attempt that
 * counts of each student and assignment (`countedAttempt()`), of those enrolled now: practice does not
 * change the data of the class (D-046).
 */
export interface WorkStats {
  /** Attempts that count. */
  readonly attempts: number;
  /** Students with some of those attempts. */
  readonly activeStudents: number;
  /** Hints asked for in those attempts. */
  readonly hints: number;
  /** Attempts passed or submitted. */
  readonly solved: number;
  /** Median seconds from opening an exercise to submitting it; null with none submitted. */
  readonly medianSeconds: number | null;
  /**
   * Students who, at some point, failed one same test as many runs in a row as its exercise allows:
   * by name, so the history says who and links to their page (7.4j).
   */
  readonly stuck: readonly LiveStudent[];
}

/** What a group did in an exercise of a block: where to look when going over the block (D-073). */
export interface ExerciseStats extends WorkStats {
  readonly assignmentId: string;
  readonly exercise: TranslatableExercise;
}

/** What a group did in a block, and in each of its exercises. */
export interface BlockStats extends WorkStats {
  readonly block: ClassBlock;
  /** Assignments that count: those the students see or somebody worked on. */
  readonly assignments: number;
  /** When the first attempt that counts was opened; null with none. */
  readonly firstAt: string | null;
  /** When an attempt that counts last changed; null with none. */
  readonly lastAt: string | null;
  /** One per assignment that counts, in the order of the block. */
  readonly exercises: readonly ExerciseStats[];
}

/** A student with exercises of a deadline not submitted. */
export interface MissingSubmission {
  readonly student: LiveStudent;
  readonly pending: number;
}

/** A due date of a block and what arrived for it, counting what its students see now. */
export interface DeadlineStats {
  readonly blockId: string;
  readonly dueAt: string;
  /** Assignments of the block with this due date. */
  readonly assignments: number;
  /** Submitted up to the date, its last hours included. */
  readonly onTime: number;
  /** Of `onTime`, those in the last `DEADLINE_LAST_HOURS`. */
  readonly lastHours: number;
  /** Submitted after the date. */
  readonly late: number;
  /** By name. */
  readonly missing: readonly MissingSubmission[];
}

/** The attempt that counts of a student in an assignment, to open its detail (D-073). */
export interface StudentAttempt {
  readonly assignmentId: string;
  readonly attemptId: string;
  readonly status: StoredAttemptStatus;
}

/** A student enrolled now and the attempts that count of theirs (D-073). */
export interface StudentProgress {
  readonly student: LiveStudent;
  /** One per assignment they started, in no order: the screen places them by block. */
  readonly attempts: readonly StudentAttempt[];
}

/** The history of a group (/docente/historico, ficha 09, D-073). */
export interface GroupHistory {
  /** Students enrolled now. */
  readonly students: number;
  /** Each of them, by name. */
  readonly progress: readonly StudentProgress[];
  /** Every block of the group, in order, also those nobody started. */
  readonly blocks: readonly BlockStats[];
  /** By date and, on the same date, by the order of their blocks. */
  readonly deadlines: readonly DeadlineStats[];
}

/**
 * The attempt that counts of a student at an assignment (`countedAttempt()`, D-046), with what the
 * student page reads of it (7.4j): raw facts of the process, which the screen phrases (D-054).
 */
export interface StudentAttemptRecord {
  readonly id: string;
  readonly status: StoredAttemptStatus;
  readonly startedAt: string;
  readonly updatedAt: string;
  /** When it was submitted; null until then. */
  readonly finishedAt: string | null;
  readonly runs: number;
  /** Hints asked for («Pedir pista»). */
  readonly hints: number;
  /** Answers of the tutor the student said did not help them («¿Te ha ayudado?», 7.4i4). */
  readonly unhelpful: number;
  /** The highest level of those hints; null without any. */
  readonly hintLevel: HintLevel | null;
  /** Failed one same test as many runs in a row as the exercise allows, as the history counts it. */
  readonly stuck: boolean;
  /** Characters brought from outside the editor, pasted or dropped. */
  readonly pastedChars: number;
  /** Times the student called the teacher from it (7.4h3). */
  readonly helpRequests: number;
  /** Times the student left the window of the attempt (7.4k4), as the timeline shows them. */
  readonly absences: number;
  /** How long they were out of it, in all. */
  readonly awayMs: number;
}

/** An exercise of a block as one student left it. */
export interface StudentExerciseRecord {
  readonly assignmentId: string;
  readonly exercise: TranslatableExercise;
  readonly dueAt: string | null;
  /** The attempt that counts; null if they did not start it. */
  readonly attempt: StudentAttemptRecord | null;
  /** Practice attempts after the one that counts. */
  readonly repetitions: number;
}

/** A block of a group with the exercises that count for the student: those they see or worked on. */
export interface StudentBlockRecord {
  readonly block: ClassBlock;
  /** In the order of the block; never empty. */
  readonly exercises: readonly StudentExerciseRecord[];
}

/** A group of the user the student is enrolled in, with what they did in it. */
export interface StudentGroupRecord {
  readonly id: string;
  /** The name of its class (5.2d). */
  readonly name: string;
  /** What tells a split apart, or null for the group of the whole class. */
  readonly label: string | null;
  readonly schoolYear: string;
  readonly subject: Subject;
  /** The blocks with exercises for the student, in order. */
  readonly blocks: readonly StudentBlockRecord[];
  /** When an attempt of theirs in the group last changed; null if they started nothing. */
  readonly lastAt: string | null;
}

/** Everything of a student in the groups of the user (/docente/alumnos/:id, ficha 14, 7.4j). */
export interface StudentRecord {
  readonly student: LiveStudent;
  /** The most recent year first, as `compareGroups()` sorts them. */
  readonly groups: readonly StudentGroupRecord[];
}

/** Statistics of a group. Abstract class without a decorator: it is the injection token (4.2, D-005). */
export abstract class StatsService {
  /** `not_found` for a group the user does not teach. */
  abstract groupHistory(groupId: string): Promise<GroupHistory>;
  /**
   * A student of the groups of the user and what they did in each (7.4j), with the same row level
   * security as their attempts: a teacher only reads the groups they teach (D-062), the
   * administration, all of them; a student, their own (7.4k4). `not_found` for a student the user
   * cannot read.
   */
  abstract studentRecord(studentId: string): Promise<StudentRecord>;
  /** The group of the attempt that changed last, of those the user teaches; null without any. */
  abstract latestGroupId(): Promise<string | null>;
}
