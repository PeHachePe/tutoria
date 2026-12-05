import type { ClassBlock } from '../../data/exercise';
import type { LiveStudent } from '../../data/live-service';
import type {
  BlockStats,
  DeadlineStats,
  ExerciseStats,
  StudentProgress,
} from '../../data/stats-service';

/** Students of the sample group of the history. */
export const SAMPLE_HISTORY_STUDENTS = 24;

/** Who got stuck in the first block, by name, each to their page (7.4j). */
const SAMPLE_STUCK: readonly LiveStudent[] = [
  { id: 'a', name: 'Aya Benali' },
  { id: 'h', name: 'Hugo Martín' },
  { id: 'l', name: 'Lucía Martín' },
];

function block(id: string, title: string): ClassBlock {
  return {
    id,
    groupId: 'sample',
    position: 1,
    title,
    sourceLocale: 'es',
    translations: {},
    isHidden: false,
    opensAt: null,
  };
}

/** Two exercises of block `id`, as assignments `{id}-1` and `{id}-2`. */
function exercises(id: string, attempts: number, hints: number): ExerciseStats[] {
  return [1, 2].map((position) => ({
    assignmentId: `${id}-${position}`,
    exercise: {
      title: `Ejercicio ${position} de ${id}`,
      statement: '',
      topics: [],
      sourceLocale: 'es',
      translations: {},
    },
    attempts: Math.ceil(attempts / 2),
    activeStudents: Math.min(Math.ceil(attempts / 2), SAMPLE_HISTORY_STUDENTS),
    hints: Math.ceil(hints / 2),
    solved: Math.ceil(attempts / 2),
    medianSeconds: 600,
    stuck: position === 1 && id === 't1' ? SAMPLE_STUCK : [],
  }));
}

/** A falling series, as in the seed, with a resit few students worked on, in grey. */
export const SAMPLE_HISTORY_BLOCKS: readonly BlockStats[] = [
  ['t1', 'Tema 1: Bucles', 48, 54, '2026-10-06'],
  ['t2', 'Tema 2: Vectores', 48, 27, '2026-10-13'],
  ['t3', 'Tema 3: Recorridos', 23, 8, '2026-10-20'],
  ['t4', 'Tema 4: Cadenas', 59, 0, '2026-10-27'],
  ['r2', 'Recuperación del tema 2', 1, 1, '2026-11-03'],
].map(([id, title, attempts, hints, day]) => ({
  block: block(id as string, title as string),
  assignments: 2,
  firstAt: `${day as string}T08:05:00.000Z`,
  lastAt: `${day as string}T09:30:00.000Z`,
  attempts: attempts as number,
  activeStudents: Math.min(attempts as number, SAMPLE_HISTORY_STUDENTS),
  hints: hints as number,
  solved: attempts as number,
  medianSeconds: 600,
  stuck: id === 't1' ? SAMPLE_STUCK : [],
  exercises: exercises(id as string, attempts as number, hints as number),
}));

/** One student who solved everything, one who left things pending and one who barely started. */
export const SAMPLE_PROGRESS: readonly StudentProgress[] = [
  {
    student: { id: 'a', name: 'Aya Benali' },
    attempts: ['t1', 't2', 't3', 't4'].flatMap((id) =>
      [1, 2].map((position) => ({
        assignmentId: `${id}-${position}`,
        attemptId: `${id}-${position}-a`,
        status: 'submitted' as const,
      })),
    ),
  },
  {
    student: { id: 'h', name: 'Hugo Martín' },
    attempts: [
      { assignmentId: 't1-1', attemptId: 't1-1-h', status: 'submitted' },
      { assignmentId: 't1-2', attemptId: 't1-2-h', status: 'submitted' },
      { assignmentId: 't2-1', attemptId: 't2-1-h', status: 'tests_failed' },
      { assignmentId: 't4-1', attemptId: 't4-1-h', status: 'in_progress' },
      { assignmentId: 'r2-1', attemptId: 'r2-1-h', status: 'passed' },
    ],
  },
  {
    student: { id: 'l', name: 'Lucía Martín' },
    attempts: [{ assignmentId: 't1-1', attemptId: 't1-1-l', status: 'submitted' }],
  },
];

/** A past due date with some of everything, to see every line of the card. */
export const SAMPLE_DEADLINE: DeadlineStats = {
  blockId: 't4',
  dueAt: '2026-11-06T22:59:00.000Z',
  assignments: 3,
  onTime: 52,
  lastHours: 14,
  late: 3,
  missing: [
    { student: { id: 'a', name: 'Aya Benali' }, pending: 2 },
    { student: { id: 'h', name: 'Hugo Martín' }, pending: 1 },
  ],
};
