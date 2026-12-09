import type { AssignedExercise, ExerciseDetail } from '../../data/exercise';
import type { GuideTask } from '../../core/guide/guide-task';
import type { AppUser } from '../../data/user';
import {
  recordAttempt,
  recordBlockOf,
  recordExercise,
  recordGroup,
  studentRecord,
} from '../../teacher/student-record/student-record-testing';
import {
  accountOf,
  activityOf,
  blocksOf,
  deadlinesOf,
  difficultiesOf,
  exerciseInfoOf,
  guideStepsOf,
  teacherViewOf,
} from './self-queries';

const NOW = Date.parse('2026-12-06T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const SUBJECT = {
  id: 's1',
  name: 'Entorno cliente',
  sourceLocale: 'es',
  translations: {},
} as const;
const OTHER = {
  id: 's2',
  name: 'Lenguajes de marcas',
  sourceLocale: 'es',
  translations: {},
} as const;

function entry(
  id: string,
  { status = 'not_started', dueAt = null, subject = SUBJECT, block = 1 } = {} as {
    status?: AssignedExercise['status'];
    dueAt?: string | null;
    subject?: typeof SUBJECT | typeof OTHER;
    block?: number;
  },
): AssignedExercise {
  return {
    exercise: { id, title: `Ejercicio ${id}`, topics: [], translations: {}, sourceLocale: 'es' },
    assignmentId: `a-${id}`,
    group: { id: subject.id, name: '2.º DAW', label: null, subject, schoolYear: '2026/27' },
    block: {
      id: `${subject.id}-b${block}`,
      groupId: subject.id,
      position: block,
      title: `Bloque ${block}`,
      sourceLocale: 'es',
      translations: {},
      isHidden: false,
      opensAt: null,
    },
    dueAt,
    updatedAt: null,
    status,
    hintCount: 0,
    hintLevel: null,
    practice: null,
    repetitions: 0,
  } as unknown as AssignedExercise;
}

const at = (days: number) => new Date(NOW + days * DAY).toISOString();

describe('deadlinesOf', () => {
  const entries = [
    entry('1', { dueAt: at(10) }),
    entry('2', { dueAt: at(-2), status: 'tests_failed' }),
    entry('3', { dueAt: at(1), status: 'submitted' }),
    entry('4', { dueAt: at(40) }),
    entry('5'),
    entry('6', { dueAt: at(3), subject: OTHER }),
  ];

  it('lists the dates not submitted, the overdue too, the soonest first', () => {
    expect(deadlinesOf(entries, NOW, 'es', {}).deadlines).toEqual([
      expect.objectContaining({ id: 'a-2', daysLeft: -2, status: 'tests_failed' }),
      expect.objectContaining({ id: 'a-6', daysLeft: 3, subject: 'Lenguajes de marcas' }),
      expect.objectContaining({ id: 'a-1', daysLeft: 10, title: 'Ejercicio 1' }),
    ]);
  });

  it('writes today and each date in the language and the time zone of the student', () => {
    const madrid = { timeZone: 'Europe/Madrid' };
    const spanish = deadlinesOf(entries, NOW, 'es', madrid);
    expect(spanish.today).toBe('domingo, 6 de diciembre de 2026');
    expect(spanish.deadlines.at(-1)?.due).toBe('miércoles, 16 de diciembre, 13:00');
    expect(deadlinesOf([], NOW, 'en', madrid).today).toBe('Sunday, December 6, 2026');
  });

  it('looks further ahead, or only at a subject', () => {
    expect(deadlinesOf(entries, NOW, 'es', { days: 60 }).deadlines).toHaveLength(4);
    expect(
      deadlinesOf(entries, NOW, 'es', { subject: 'marcas' }).deadlines.map(({ id }) => id),
    ).toEqual(['a-6']);
  });
});

describe('blocksOf', () => {
  it('gives the blocks of each subject in order, with the passed and the nearest date', () => {
    const entries = [
      entry('1', { block: 2, dueAt: at(5) }),
      entry('2', { block: 1, status: 'passed' }),
      entry('3', { block: 2, dueAt: at(2), status: 'submitted' }),
      entry('4', { subject: OTHER }),
    ];
    expect(blocksOf(entries, 'es')).toEqual({
      subjects: [
        {
          subject: 'Entorno cliente',
          group: '2.º DAW',
          blocks: [
            { title: 'Bloque 1', exercises: 1, passed: 1, nextDueAt: null },
            { title: 'Bloque 2', exercises: 2, passed: 1, nextDueAt: at(5) },
          ],
        },
        expect.objectContaining({ subject: 'Lenguajes de marcas' }),
      ],
    });
    expect(blocksOf(entries, 'es', 'cliente').subjects).toHaveLength(1);
  });
});

const record = studentRecord([
  recordGroup({
    blocks: [
      recordBlockOf('Tema 1', [
        recordExercise(
          'Tabla',
          recordAttempt('t', { status: 'submitted', runs: 2, hints: 0, hintLevel: null }),
          {
            exercise: {
              title: 'Tabla',
              statement: '',
              topics: ['bucles'],
              sourceLocale: 'es',
              translations: {},
            },
          },
        ),
        recordExercise(
          'Pares',
          recordAttempt('p', {
            status: 'tests_failed',
            runs: 9,
            hints: 3,
            hintLevel: 3,
            unhelpful: 2,
            stuck: true,
            pastedChars: 120,
            helpRequests: 1,
            absences: 2,
            awayMs: 5 * 60_000,
            startedAt: at(-3),
            updatedAt: at(-1),
            finishedAt: null,
          }),
          {
            exercise: {
              title: 'Pares',
              statement: '',
              topics: ['bucles', 'condiciones'],
              sourceLocale: 'es',
              translations: {},
            },
          },
        ),
        recordExercise('Nada', null),
      ]),
    ],
  }),
  recordGroup({ id: 'g2', subject: OTHER, blocks: [] }),
]);

describe('difficultiesOf', () => {
  it('adds up each topic and block, the hardest first', () => {
    const { byTopic, byBlock } = difficultiesOf(record, 'es');
    expect(byTopic.map(({ topic }) => topic)).toEqual(['bucles', 'condiciones']);
    expect(byTopic[0]).toEqual({
      topic: 'bucles',
      exercises: 2,
      passed: 1,
      failing: 1,
      inProgress: 0,
      runs: 11,
      hints: 3,
      hintLevel: 3,
      stuck: 1,
    });
    expect(byBlock).toEqual([
      expect.objectContaining({ block: 'Tema 1 · Programación básica', exercises: 3, stuck: 1 }),
    ]);
    expect(difficultiesOf(record, 'es', 'marcas').byBlock).toEqual([]);
  });

  it('counts what is in progress, and keeps the order of topics that struggle the same', () => {
    const started = studentRecord([
      recordGroup({
        blocks: [
          recordBlockOf('Tema 1', [
            recordExercise('Suma', recordAttempt('s', { status: 'in_progress' }), {
              exercise: {
                title: 'Suma',
                statement: '',
                topics: ['variables', 'operadores'],
                sourceLocale: 'es',
                translations: {},
              },
            }),
          ]),
        ],
      }),
    ]);
    const { byTopic } = difficultiesOf(started, 'es');
    expect(byTopic.map(({ topic }) => topic)).toEqual(['variables', 'operadores']);
    expect(byTopic[0].inProgress).toBe(1);
  });
});

describe('activityOf', () => {
  it('counts each week what was started, worked on and submitted, and the days since', () => {
    const { weeks, daysSinceLastWork } = activityOf(record, NOW, 14);
    expect(weeks).toHaveLength(2);
    expect(weeks[1]).toEqual({
      from: '2026-11-29',
      to: '2026-12-06',
      started: 1,
      workedOn: 1,
      submitted: 0,
    });
    expect(weeks[0].workedOn).toBe(0);
    expect(daysSinceLastWork).toBe(1);
    expect(
      activityOf(studentRecord([recordGroup({ blocks: [] })]), NOW).daysSinceLastWork,
    ).toBeNull();
  });
});

describe('teacherViewOf', () => {
  it('gives what the teacher sees of each exercise worked on, absences and pastes too', () => {
    const [group] = teacherViewOf(record, 'es').groups;
    expect(group.exercises).toHaveLength(2);
    expect(group.exercises[1]).toEqual({
      title: 'Pares',
      block: 'Tema 1',
      status: 'tests_failed',
      runs: 9,
      hints: 3,
      hintLevel: 3,
      unhelpfulAnswers: 2,
      stuck: true,
      helpRequests: 1,
      pastedChars: 120,
      timesLeftTheWindow: 2,
      minutesAway: 5,
    });
    expect(teacherViewOf(record, 'es', 'marcas').groups).toEqual([
      { subject: 'Lenguajes de marcas', group: '1.º DAW A', exercises: [] },
    ]);
  });
});

describe('accountOf', () => {
  it('gives the name, the email and each group with its teacher', () => {
    const user = { name: 'Lucía', email: 'lucia@tutoria.test' } as AppUser;
    expect(accountOf(user, record, [{ groupId: 'g1', teacherName: 'Marta' }], 'es')).toEqual({
      name: 'Lucía',
      email: 'lucia@tutoria.test',
      groups: [
        {
          class: '1.º DAW A',
          subject: 'Programación básica',
          schoolYear: '2026/27',
          teacher: 'Marta',
        },
        {
          class: '1.º DAW A',
          subject: 'Lenguajes de marcas',
          schoolYear: '2026/27',
          teacher: null,
        },
      ],
    });
  });
});

describe('exerciseInfoOf', () => {
  it('gives the statement and its examples, and only counts the hidden tests', () => {
    const base = entry('1');
    const detail = {
      ...base,
      exercise: {
        ...base.exercise,
        statement: 'Suma los números.',
        topics: ['vectores'],
        difficulty: 'medium',
        functionName: 'sum',
        parameters: ['numbers'],
      },
      visibleTests: [
        {
          id: 't1',
          exerciseId: '1',
          input: [[1, 2]],
          expectedOutput: 3,
          isHidden: false,
          position: 1,
        },
      ],
      hiddenTestCount: 4,
    } as unknown as ExerciseDetail;
    expect(exerciseInfoOf(detail, 'es')).toEqual({
      id: 'a-1',
      title: 'Ejercicio 1',
      statement: 'Suma los números.',
      topics: ['vectores'],
      difficulty: 'medium',
      block: 'Bloque 1',
      subject: 'Entorno cliente',
      dueAt: null,
      function: 'sum(numbers)',
      examples: [{ call: 'sum([1, 2])', returns: '3' }],
      hiddenTests: 4,
    });
  });
});

describe('guideStepsOf', () => {
  const task = (id: string, title: string): GuideTask =>
    ({
      id,
      title,
      summary: `Para ${title}`,
      keywords: [],
      screen: 'catalog',
      doneBy: id === 'start' ? 'started' : undefined,
      steps: [
        { title: 'Paso', text: 'Haz esto', action: 'Pulsa' },
        { title: 'Otro', text: 'Mira' },
      ],
    }) as GuideTask;
  const start = task('start', 'Empezar un ejercicio');
  const run = task('run', 'Ejecutar las pruebas');
  const facts = { known: new Set(['started'] as const), places: {} };

  it('lists the tasks, the first steps and what is done', () => {
    expect(guideStepsOf([start, run], [start], { done: {} }, facts)).toEqual({
      tasks: [
        {
          title: 'Empezar un ejercicio',
          summary: 'Para Empezar un ejercicio',
          firstStep: true,
          done: true,
        },
        {
          title: 'Ejecutar las pruebas',
          summary: 'Para Ejecutar las pruebas',
          firstStep: false,
          done: false,
        },
      ],
    });
  });

  it('gives the steps of the tasks asked for', () => {
    const { tasks } = guideStepsOf([start, run], [], {}, facts, 'pruebas');
    expect(tasks[0]).not.toHaveProperty('steps');
    expect(tasks[1].steps).toEqual([
      { title: 'Paso', text: 'Haz esto', action: 'Pulsa' },
      { title: 'Otro', text: 'Mira' },
    ]);
  });
});
