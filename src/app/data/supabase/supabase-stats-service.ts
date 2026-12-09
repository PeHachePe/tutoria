import { inject, Service } from '@angular/core';

import type { StoredAttemptStatus } from '../attempt';
import { DataError } from '../data-error';
import {
  type BlockStats,
  type DeadlineStats,
  type GroupHistory,
  StatsService,
  type StudentProgress,
  type StudentRecord,
  type WorkStats,
} from '../stats-service';
import { studentRecordOf } from '../student-record';
import type { Database } from './database.types';
import { SUPABASE_CLIENT } from './supabase-client';
import { unwrap } from './supabase-error';
import {
  toClassBlock,
  toExercise,
  toIso,
  toIsoOrNull,
  toProcessEvent,
  toSubject,
} from './supabase-rows';

type Functions = Database['public']['Functions'];
type WorkRow = Functions['group_work_stats']['Returns'][number];
type DeadlineRow = Functions['group_deadline_stats']['Returns'][number];
type StudentRow = Functions['group_student_attempts']['Returns'][number];

/**
 * The groups of the student the user reads, with their blocks and exercises: the row level security
 * leaves a teacher the enrollments of the groups they teach, and the administration all of them.
 */
const STUDENT_GROUPS =
  'class_group(id, label, school_class(name, school_year), subject(*), class_block(*), exercise_assignment(id, block_id, position, is_hidden, due_at, exercise(*)))';

/**
 * The attempts of the student the user reads (`can_read_attempt`), with their events, and without
 * their code, which the page does not show.
 */
const STUDENT_ATTEMPTS =
  'id, assignment_id, number, status, started_at, updated_at, finished_at, process_event(*), tutor_interaction(attempt_id, helpful)';

/** An attempt that counts, with when it was opened and last changed. */
interface DatedAttempt {
  readonly assignmentId: string;
  readonly startedAt: string;
  readonly updatedAt: string;
}

/** The figures of a block nobody has counted yet: one created between the requests. */
const NO_WORK: WorkStats = {
  attempts: 0,
  activeStudents: 0,
  hints: 0,
  solved: 0,
  medianSeconds: null,
  stuck: [],
};

/**
 * The history of a group and the page of a student in Supabase (4.5, D-073, D-118, 7.4j). The counts come from `group_work_stats`
 * and `group_deadline_stats`, and the attempts that count of each student from
 * `group_student_attempts`, which follow the rules of `groupHistoryOf()` and answer `P0002`
 * (`not_found`) for a group the user does not teach; the blocks and the texts of their exercises,
 * from the tables. When each block was worked on comes from those attempts.
 */
@Service({ autoProvided: false })
export class SupabaseStatsService extends StatsService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  /** Four requests at once: the blocks with their exercises, and the three functions. */
  async groupHistory(groupId: string): Promise<GroupHistory> {
    const [blockAnswer, workAnswer, deadlineAnswer, studentAnswer] = await Promise.all([
      this.supabase
        .from('class_block')
        .select('*, exercise_assignment(id, exercise(*))')
        .eq('group_id', groupId)
        .order('position')
        .order('position', { referencedTable: 'exercise_assignment' }),
      this.supabase.rpc('group_work_stats', { target_group_id: groupId }),
      this.supabase.rpc('group_deadline_stats', { target_group_id: groupId }),
      this.supabase.rpc('group_student_attempts', { target_group_id: groupId }),
    ]);
    const work = unwrap(workAnswer);
    const deadlineRows = unwrap(deadlineAnswer);
    const rows = unwrap(blockAnswer);
    const studentRows = unwrap(studentAnswer);
    const workOf = new Map(work.map((row) => [row.id, row]));
    const dated = studentRows.flatMap(datedAttempts);
    const names = new Map(studentRows.map((row) => [row.student_id, row.student_name]));
    const toWorkStats = (row: WorkRow) => workStatsOf(row, names);

    const blocks = rows.map(({ exercise_assignment, ...row }): BlockStats => {
      const stats = workOf.get(row.id);
      return {
        block: toClassBlock(row),
        assignments: stats?.assignments ?? 0,
        ...datesOf(dated, new Set(exercise_assignment.map(({ id }) => id))),
        ...(stats ? toWorkStats(stats) : NO_WORK),
        // Those with figures are the assignments that count
        exercises: exercise_assignment.flatMap(({ id, exercise }) => {
          const ofExercise = workOf.get(id);
          return ofExercise
            ? [{ assignmentId: id, exercise: toExercise(exercise), ...toWorkStats(ofExercise) }]
            : [];
        }),
      };
    });

    // The due dates are of these blocks: both answers are of the same group
    const order = new Map(rows.map((row, index) => [row.id, index]));
    const position = (blockId: string) => order.get(blockId) as number;
    const deadlines = deadlineRows
      .map(toDeadlineStats)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt) || position(a.blockId) - position(b.blockId));

    const progress = studentRows
      .map(toStudentProgress)
      .sort((a, b) => a.student.name.localeCompare(b.student.name, 'es'));

    return { students: work[0]?.students ?? 0, progress, blocks, deadlines };
  }

  /**
   * Three requests at once, under the row level security, without functions of its own: the
   * student (a teacher only reads those of the groups they teach), their groups and their attempts
   * with their events, which `studentRecordOf()` reads with the rules of the mock data.
   */
  async studentRecord(studentId: string): Promise<StudentRecord> {
    const [userAnswer, enrollmentAnswer, attemptAnswer] = await Promise.all([
      this.supabase.from('app_user').select('id, name, role').eq('id', studentId).maybeSingle(),
      this.supabase.from('enrollment').select(STUDENT_GROUPS).eq('user_id', studentId),
      this.supabase
        .from('attempt')
        .select(STUDENT_ATTEMPTS)
        .eq('user_id', studentId)
        .not('assignment_id', 'is', null),
    ]);
    const user = unwrap(userAnswer);
    const enrollments = unwrap(enrollmentAnswer);
    const attempts = unwrap(attemptAnswer);
    if (user?.role !== 'student') {
      throw new DataError('not_found');
    }
    return studentRecordOf({
      student: { id: user.id, name: user.name },
      groups: enrollments.map(({ class_group: group }) => ({
        id: group.id,
        name: group.school_class.name,
        label: group.label,
        schoolYear: group.school_class.school_year,
        subject: toSubject(group.subject),
        blocks: group.class_block.map(toClassBlock),
        assignments: group.exercise_assignment.map((row) => ({
          id: row.id,
          blockId: row.block_id,
          position: row.position,
          isHidden: row.is_hidden,
          dueAt: toIsoOrNull(row.due_at),
          exercise: toExercise(row.exercise),
        })),
      })),
      attempts: attempts.map((row) => ({
        id: row.id,
        assignmentId: row.assignment_id,
        number: row.number,
        status: row.status,
        startedAt: toIso(row.started_at),
        updatedAt: toIso(row.updated_at),
        finishedAt: toIsoOrNull(row.finished_at),
      })),
      events: attempts.flatMap(({ process_event }) => process_event.map(toProcessEvent)),
      // Only what «¿Te ha ayudado?» needs of each answer (7.4i4): the page says nothing else of them
      interactions: attempts.flatMap(({ tutor_interaction }) =>
        tutor_interaction.map((row) => ({
          attemptId: row.attempt_id,
          ...(row.helpful === null ? {} : { helpful: row.helpful }),
        })),
      ),
      now: new Date().toISOString(),
    });
  }

  /** The attempts the row level security lets the user read: those of the groups they teach. */
  async latestGroupId(): Promise<string | null> {
    const attempt = unwrap(
      await this.supabase
        .from('attempt')
        .select('exercise_assignment!inner(group_id)')
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    );
    return attempt?.exercise_assignment.group_id ?? null;
  }
}

/** The parallel arrays of the row, back to one attempt each. */
function toStudentProgress(row: StudentRow): StudentProgress {
  return {
    student: { id: row.student_id, name: row.student_name },
    attempts: row.attempt_ids.map((attemptId, index) => ({
      assignmentId: row.assignment_ids[index],
      attemptId,
      status: row.statuses[index] as StoredAttemptStatus,
    })),
  };
}

function datedAttempts(row: StudentRow): DatedAttempt[] {
  return row.assignment_ids.map((assignmentId, index) => ({
    assignmentId,
    startedAt: toIso(row.started_ats[index]),
    updatedAt: toIso(row.updated_ats[index]),
  }));
}

/** From the first attempt of the block opened to the last one changed; null without attempts. */
function datesOf(
  attempts: readonly DatedAttempt[],
  assignmentIds: ReadonlySet<string>,
): Pick<BlockStats, 'firstAt' | 'lastAt'> {
  const own = attempts.filter(({ assignmentId }) => assignmentIds.has(assignmentId));
  return {
    firstAt:
      own
        .map(({ startedAt }) => startedAt)
        .sort()
        .at(0) ?? null,
    lastAt:
      own
        .map(({ updatedAt }) => updatedAt)
        .sort()
        .at(-1) ?? null,
  };
}

/** The figures of a row, with who got stuck by name: the names are those of the students (7.4j). */
function workStatsOf(row: WorkRow, names: ReadonlyMap<string, string>): WorkStats {
  return {
    attempts: row.attempts,
    activeStudents: row.active_students,
    hints: row.hints,
    solved: row.solved,
    // The function answers 0 for a median that does not exist: no submission takes no time
    medianSeconds: row.median_seconds === 0 ? null : row.median_seconds,
    // A student enrolled between the requests has no name yet: left out until the next read
    stuck: row.stuck_student_ids
      .flatMap((id) => {
        const name = names.get(id);
        return name === undefined ? [] : [{ id, name }];
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es')),
  };
}

/** The three parallel arrays of the row, back to one student each, by name. */
function toDeadlineStats(row: DeadlineRow): DeadlineStats {
  return {
    blockId: row.block_id,
    dueAt: toIso(row.due_at),
    assignments: row.assignments,
    onTime: row.on_time,
    lastHours: row.last_hours,
    late: row.late,
    missing: row.missing_ids
      .map((id, index) => ({
        student: { id, name: row.missing_names[index] },
        pending: row.missing_pending[index],
      }))
      .sort((a, b) => a.student.name.localeCompare(b.student.name, 'es')),
  };
}
