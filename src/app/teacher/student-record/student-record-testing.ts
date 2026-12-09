import type { ClassBlock } from '../../data/exercise';
import type {
  StudentAttemptRecord,
  StudentBlockRecord,
  StudentExerciseRecord,
  StudentGroupRecord,
  StudentRecord,
} from '../../data/stats-service';

/** Test helpers of the student page: records with what each test changes. */

export function recordBlock(id: string, position = 1): ClassBlock {
  return {
    id,
    groupId: 'g1',
    position,
    title: id,
    sourceLocale: 'es',
    translations: {},
    isHidden: false,
    opensAt: null,
  };
}

/** The attempt that counts, submitted half an hour after it was opened, with `changes`. */
export function recordAttempt(
  id: string,
  changes: Partial<StudentAttemptRecord> = {},
): StudentAttemptRecord {
  return {
    id,
    status: 'submitted',
    startedAt: '2026-10-06T08:00:00.000Z',
    updatedAt: '2026-10-06T08:30:00.000Z',
    finishedAt: '2026-10-06T08:30:00.000Z',
    runs: 3,
    hints: 1,
    hintLevel: 1,
    unhelpful: 0,
    stuck: false,
    pastedChars: 0,
    helpRequests: 0,
    absences: 0,
    awayMs: 0,
    ...changes,
  };
}

/** An exercise titled `title`, with its attempt (null: not started) and `changes`. */
export function recordExercise(
  title: string,
  attempt: StudentAttemptRecord | null = recordAttempt(`attempt-${title}`),
  changes: Partial<StudentExerciseRecord> = {},
): StudentExerciseRecord {
  return {
    assignmentId: `x-${title}`,
    exercise: { title, statement: '', topics: [], sourceLocale: 'es', translations: {} },
    dueAt: null,
    attempt,
    repetitions: 0,
    ...changes,
  };
}

export function recordBlockOf(
  id: string,
  exercises: readonly StudentExerciseRecord[],
  position = 1,
): StudentBlockRecord {
  return { block: recordBlock(id, position), exercises };
}

export function recordGroup(changes: Partial<StudentGroupRecord> = {}): StudentGroupRecord {
  return {
    id: 'g1',
    name: '1.º DAW A',
    label: null,
    schoolYear: '2026/27',
    subject: { id: 'subject-1', name: 'Programación básica', sourceLocale: 'es', translations: {} },
    blocks: [recordBlockOf('Tema 1', [recordExercise('Tabla')])],
    lastAt: '2026-10-06T08:30:00.000Z',
    ...changes,
  };
}

export function studentRecord(
  groups: readonly StudentGroupRecord[] = [recordGroup()],
): StudentRecord {
  return { student: { id: 'u-hugo', name: 'Hugo Sánchez' }, groups };
}
