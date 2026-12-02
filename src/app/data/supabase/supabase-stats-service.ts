import { inject, Service } from '@angular/core';

import type { StoredAttemptStatus } from '../attempt';
import {
  type BlockStats,
  type DeadlineStats,
  type GroupHistory,
  StatsService,
  type StudentProgress,
  type WorkStats,
} from '../stats-service';
import type { Database } from './database.types';
import { SUPABASE_CLIENT } from './supabase-client';
import { unwrap } from './supabase-error';
import { toClassBlock, toExercise, toIso } from './supabase-rows';

type Functions = Database['public']['Functions'];
type WorkRow = Functions['group_work_stats']['Returns'][number];
type DeadlineRow = Functions['group_deadline_stats']['Returns'][number];
type StudentRow = Functions['group_student_attempts']['Returns'][number];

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
  stuckStudents: 0,
};

/**
 * The history of a group in Supabase (4.5, D-073, D-118). The counts come from `group_work_stats`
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

function toWorkStats(row: WorkRow): WorkStats {
  return {
    attempts: row.attempts,
    activeStudents: row.active_students,
    hints: row.hints,
    solved: row.solved,
    // The function answers 0 for a median that does not exist: no submission takes no time
    medianSeconds: row.median_seconds === 0 ? null : row.median_seconds,
    stuckStudents: row.stuck_students,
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
