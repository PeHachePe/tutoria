import type { ToolRequest } from '../../data/tutor';

/*
 * What the tutor draws under an answer (7.4k4b), with data as its queries give them: the card of the
 * progress, the bar charts, the pie and the ring, and the table. Only for the showcase.
 */

const PROGRESS = {
  subjects: [
    {
      subject: 'Programación',
      group: '1.º DAW A',
      assigned: 12,
      passed: 7,
      submitted: 5,
      readyToSubmit: 2,
      toPass: 5,
      inProgress: 2,
      failing: 1,
      notStarted: 2,
    },
    {
      subject: 'Desarrollo web en entorno cliente',
      group: '2.º DAW A',
      assigned: 8,
      passed: 3,
      submitted: 2,
      readyToSubmit: 1,
      toPass: 5,
      inProgress: 1,
      failing: 2,
      notStarted: 2,
    },
  ],
  total: {
    assigned: 20,
    passed: 10,
    submitted: 7,
    readyToSubmit: 3,
    toPass: 10,
    inProgress: 3,
    failing: 3,
    notStarted: 4,
  },
};

const DIFFICULTIES = {
  byTopic: [
    {
      topic: 'bucles',
      exercises: 4,
      passed: 2,
      failing: 1,
      inProgress: 1,
      runs: 18,
      hints: 6,
      hintLevel: 3,
      stuck: 1,
    },
    {
      topic: 'vectores',
      exercises: 3,
      passed: 2,
      failing: 1,
      inProgress: 0,
      runs: 9,
      hints: 3,
      hintLevel: 2,
      stuck: 0,
    },
    {
      topic: 'cadenas',
      exercises: 3,
      passed: 3,
      failing: 0,
      inProgress: 0,
      runs: 6,
      hints: 1,
      hintLevel: 1,
      stuck: 0,
    },
    {
      topic: 'condicionales',
      exercises: 2,
      passed: 2,
      failing: 0,
      inProgress: 0,
      runs: 3,
      hints: 0,
      hintLevel: 0,
      stuck: 0,
    },
  ],
  byBlock: [],
};

const DEADLINES = {
  today: 'lunes, 7 de diciembre de 2026',
  deadlines: [
    {
      id: 'a1',
      title: 'Suma de un vector',
      subject: 'Programación',
      status: 'tests_failed',
      due: 'lunes, 7 de diciembre, 23:59',
      daysLeft: -1,
    },
    {
      id: 'a2',
      title: 'Palíndromo',
      subject: 'Programación',
      status: 'passed',
      due: 'martes, 8 de diciembre, 23:59',
      daysLeft: 1,
    },
    {
      id: 'a3',
      title: 'Contar vocales',
      subject: 'Desarrollo web en entorno cliente',
      status: 'not_started',
      due: 'viernes, 11 de diciembre, 23:59',
      daysLeft: 4,
    },
  ],
};

const ACTIVITY = {
  weeks: [
    { from: '2026-11-09', to: '2026-11-16', started: 2, workedOn: 3, submitted: 1 },
    { from: '2026-11-16', to: '2026-11-23', started: 1, workedOn: 2, submitted: 0 },
    { from: '2026-11-23', to: '2026-11-30', started: 3, workedOn: 5, submitted: 2 },
    { from: '2026-11-30', to: '2026-12-07', started: 2, workedOn: 4, submitted: 1 },
  ],
  daysSinceLastWork: 0,
};

const STATS = {
  exercise: 'Suma de un vector',
  status: 'tests_failed',
  attempts: [{ number: 1, status: 'tests_failed' }],
  runs: 9,
  failedRuns: 6,
  lastRun: { passed: 2, failed: 1 },
  hints: 2,
  hintLevel: 2,
};

function shown(query: string, as: string, data: unknown): ToolRequest {
  return { name: 'showData', arguments: { query, as }, data };
}

/** Each form the tutor can choose, with a caption for the showcase. */
export const TUTOR_DATA_SAMPLES: readonly {
  readonly caption: string;
  readonly call: ToolRequest;
}[] = [
  {
    caption: 'Tarjeta de progreso («progress»)',
    call: shown('getMyProgress', 'progress', PROGRESS),
  },
  {
    caption: 'Barras de las dificultades («bar»)',
    call: shown('getMyDifficulties', 'bar', DIFFICULTIES),
  },
  { caption: 'Anillo del progreso («donut»)', call: shown('getMyProgress', 'donut', PROGRESS) },
  { caption: 'Sectores de las ejecuciones («pie»)', call: shown('getExerciseStats', 'pie', STATS) },
  {
    caption: 'Tabla de las fechas de entrega («table»)',
    call: shown('getDeadlines', 'table', DEADLINES),
  },
  { caption: 'Barras de la actividad («bar»)', call: shown('getMyActivity', 'bar', ACTIVITY) },
];

/** What the tutor suggests after the progress, as the scripted tutor does. */
export const SAMPLE_REPLIES: readonly string[] = [
  'Ponme el siguiente',
  '¿Cuándo tengo que entregar?',
];
