import type { ClassBlock } from '../../data/exercise';
import type {
  StudentAttemptRecord,
  StudentExerciseRecord,
  StudentGroupRecord,
} from '../../data/stats-service';

/** The sample student of the showcase (7.4j). */
export const SAMPLE_STUDENT_ID = 'sample-student';

const DAY = 24 * 60 * 60 * 1000;
const START = Date.parse('2026-10-05T08:00:00.000Z');

function block(id: string, title: string, position: number): ClassBlock {
  return {
    id,
    groupId: 'sample',
    position,
    title,
    sourceLocale: 'es',
    translations: {},
    isHidden: false,
    opensAt: null,
  };
}

/** An attempt opened `day` days after the start, with what it changes. */
function attempt(
  id: string,
  day: number,
  changes: Partial<StudentAttemptRecord> = {},
): StudentAttemptRecord {
  const startedAt = new Date(START + day * DAY).toISOString();
  const finishedAt = new Date(START + day * DAY + 25 * 60 * 1000).toISOString();
  return {
    id,
    status: 'submitted',
    startedAt,
    updatedAt: finishedAt,
    finishedAt,
    runs: 4,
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

function exercise(
  title: string,
  record: StudentAttemptRecord | null,
  repetitions = 0,
): StudentExerciseRecord {
  return {
    assignmentId: `sample-${title}`,
    exercise: { title, statement: '', topics: [], sourceLocale: 'es', translations: {} },
    dueAt: null,
    attempt: record,
    repetitions,
  };
}

/**
 * A student who asks for fewer hints block after block: stuck once and with the top hint in the
 * first one, one paste submitted with few runs, a call and some practice.
 */
export const SAMPLE_STUDENT_GROUP: StudentGroupRecord = {
  id: 'sample',
  name: '1.º DAW A',
  label: null,
  schoolYear: '2026/27',
  subject: { id: 'sample', name: 'Programación', sourceLocale: 'es', translations: {} },
  lastAt: new Date(START + 22 * DAY).toISOString(),
  blocks: [
    {
      block: block('sb1', 'Tema 1 · Variables', 1),
      exercises: [
        exercise(
          'Tabla de multiplicar',
          attempt('sa1', 0, { hints: 4, hintLevel: 3, stuck: true }),
        ),
        exercise('Par o impar', attempt('sa2', 1, { hints: 2, hintLevel: 2, helpRequests: 1 }), 1),
      ],
    },
    {
      block: block('sb2', 'Tema 2 · Bucles', 2),
      exercises: [
        exercise('Contar vocales', attempt('sa3', 8, { hints: 2, hintLevel: 2 })),
        exercise('Suma de dígitos', attempt('sa4', 9, { hints: 1, runs: 1, pastedChars: 240 })),
      ],
    },
    {
      block: block('sb3', 'Tema 3 · Funciones', 3),
      exercises: [
        exercise('Máximo de tres', attempt('sa5', 15, { hints: 0, hintLevel: null })),
        exercise(
          'Palíndromo',
          attempt('sa6', 22, {
            status: 'tests_failed',
            hints: 1,
            finishedAt: null,
            updatedAt: new Date(START + 22 * DAY).toISOString(),
          }),
        ),
        exercise('Fibonacci', null),
      ],
    },
    {
      block: block('sb4', 'Tema 4 · Listas', 4),
      exercises: [exercise('Invertir una lista', null), exercise('Mediana', null)],
    },
  ],
};
