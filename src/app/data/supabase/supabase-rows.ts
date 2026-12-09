import type { Attempt } from '../attempt';
import type { ClassBlock, Exercise, ExerciseAssignment, Test } from '../exercise';
import type { ExerciseTranslations } from '../localized-text';
import type { ProcessEvent } from '../process-event';
import type { Subject } from '../subject';
import type { HintLevel, Intensity, ToolRequest, TutorInteraction } from '../tutor';
import type { AppUser, ClassGroup, SchoolClass } from '../user';
import type { Database } from './database.types';

type Tables = Database['public']['Tables'];

/** A row of a table, as PostgREST returns it. */
export type Row<Table extends keyof Tables> = Tables[Table]['Row'];

/**
 * The same ISO format the mock data uses (`2026-09-01T08:00:00.000Z`): Postgres answers with its
 * own (`2026-09-01 08:00:00+00`), and the screens sort dates as text.
 */
export function toIso(timestamp: string): string {
  return new Date(timestamp).toISOString();
}

export function toIsoOrNull(timestamp: string | null): string | null {
  return timestamp === null ? null : toIso(timestamp);
}

/** From the columns of the database to the types of the app (`data/*.ts`). */
export function toAppUser(row: Row<'app_user'>): AppUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
    privacyNoticeSeenAt: toIsoOrNull(row.privacy_notice_seen_at),
    mustChangePassword: row.must_change_password,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export function toExercise(row: Row<'exercise'>): Exercise {
  return {
    id: row.id,
    title: row.title,
    statement: row.statement,
    difficulty: row.difficulty,
    topics: row.topics,
    sourceLocale: row.source_locale,
    // A check of the table gives it this shape (is_valid_exercise_translations)
    translations: row.translations as ExerciseTranslations,
    language: row.language,
    functionName: row.function_name,
    parameters: row.parameters,
    maxRepeatedFailures: row.max_repeated_failures,
    maxIdleMinutes: row.max_idle_minutes,
    createdBy: row.created_by,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    archivedAt: toIsoOrNull(row.archived_at),
  };
}

export function toClassGroup(row: Row<'class_group'>): ClassGroup {
  return {
    id: row.id,
    classId: row.class_id,
    label: row.label,
    teacherId: row.teacher_id,
    subjectId: row.subject_id,
    examMode: row.exam_mode,
  };
}

export function toSchoolClass(row: Row<'school_class'>): SchoolClass {
  return {
    id: row.id,
    name: row.name,
    schoolYear: row.school_year,
    createdBy: row.created_by,
    createdAt: toIso(row.created_at),
    reopened: row.reopened,
  };
}

export function toSubject(row: Row<'subject'>): Subject {
  return {
    id: row.id,
    name: row.name,
    sourceLocale: row.source_locale,
    // A check of the table gives it this shape (is_valid_text_translations)
    translations: row.translations as Subject['translations'],
  };
}

export function toClassBlock(row: Row<'class_block'>): ClassBlock {
  return {
    id: row.id,
    groupId: row.group_id,
    position: row.position,
    title: row.title,
    sourceLocale: row.source_locale,
    // A check of the table gives it this shape (is_valid_text_translations)
    translations: row.translations as ClassBlock['translations'],
    isHidden: row.is_hidden,
    opensAt: toIsoOrNull(row.opens_at),
  };
}

export function toAssignment(row: Row<'exercise_assignment'>): ExerciseAssignment {
  return {
    id: row.id,
    groupId: row.group_id,
    blockId: row.block_id,
    exerciseId: row.exercise_id,
    position: row.position,
    isHidden: row.is_hidden,
    dueAt: toIsoOrNull(row.due_at),
  };
}

export function toTest(row: Row<'test'>): Test {
  return {
    id: row.id,
    exerciseId: row.exercise_id,
    // A check of the table makes it a JSON array
    input: row.input as unknown[],
    expectedOutput: row.expected_output,
    isHidden: row.is_hidden,
    position: row.position,
  };
}

export function toAttempt(row: Row<'attempt'>): Attempt {
  return {
    id: row.id,
    exerciseId: row.exercise_id,
    userId: row.user_id,
    assignmentId: row.assignment_id,
    number: row.number,
    currentCode: row.current_code,
    finalCode: row.final_code,
    status: row.status,
    startedAt: toIso(row.started_at),
    finishedAt: toIsoOrNull(row.finished_at),
    updatedAt: toIso(row.updated_at),
  };
}

export function toProcessEvent(row: Row<'process_event'>): ProcessEvent {
  // Each type keeps its own detail: the server and the browser write it with that shape (2.8)
  return {
    id: row.id,
    attemptId: row.attempt_id,
    type: row.type,
    timestamp: toIso(row.timestamp),
    detail: row.detail,
  } as ProcessEvent;
}

export function toTutorInteraction(row: Row<'tutor_interaction'>): TutorInteraction {
  return {
    id: row.id,
    attemptId: row.attempt_id,
    trigger: row.trigger,
    // Checks of the table keep both between 1 and 3
    hintLevel: row.hint_level as HintLevel,
    studentMessage: row.student_message,
    ...(row.channel ? { channel: row.channel } : {}),
    transcript: row.transcript,
    emotion: row.emotion,
    intensity: row.intensity as Intensity,
    elusion: row.elusion,
    // A check of the table makes it a list, and only the server writes it, with calls it checked
    actions: row.actions as unknown as ToolRequest[],
    promptVersion: row.prompt_version,
    ...(row.model ? { model: row.model } : {}),
    // «¿Te ha ayudado?» (7.4i4): null while the student says nothing
    ...(row.helpful === null ? {} : { helpful: row.helpful }),
    createdAt: toIso(row.created_at),
  };
}
