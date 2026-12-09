import type { AttemptStatus } from '../../data/attempt';
import type { AssignedExercise, AssignedGroup, Difficulty } from '../../data/exercise';
import {
  findAssigned,
  ofSubject,
  pickAssigned,
  progressSummary,
  searchAssigned,
} from './assigned-queries';

const BASIC: AssignedGroup = {
  id: 'dam',
  name: '1.º DAM B',
  label: null,
  subject: {
    id: 'basic',
    name: 'Programación básica',
    sourceLocale: 'es',
    translations: { en: { name: 'Basic programming' } },
  },
  schoolYear: '2026/27',
};
const ADVANCED: AssignedGroup = {
  id: 'dam-adv',
  name: '1.º DAM B',
  label: null,
  subject: { id: 'adv', name: 'Programación avanzada', sourceLocale: 'es', translations: {} },
  schoolYear: '2026/27',
};

function entry(
  id: string,
  title: string,
  status: AttemptStatus = 'not_started',
  {
    group = BASIC,
    block = 'Tema 1: Variables',
    topics = [] as string[],
    difficulty = 'initial' as Difficulty,
    updatedAt = null as string | null,
  } = {},
): AssignedExercise {
  return {
    exercise: {
      id,
      title,
      statement: '',
      topics,
      sourceLocale: 'es',
      translations: { en: { title: `${title} (en)`, statement: '', topics } },
      difficulty,
    } as unknown as AssignedExercise['exercise'],
    assignmentId: `a-${id}`,
    group,
    block: {
      id: `${group.id}-${block}`,
      groupId: group.id,
      position: 1,
      title: block,
      sourceLocale: 'es',
      translations: {},
      isHidden: false,
      opensAt: null,
    },
    dueAt: null,
    updatedAt,
    status,
    hintCount: 0,
    hintLevel: null,
    practice: null,
    repetitions: 0,
  };
}

const ENTRIES = [
  entry('1', 'Suma de un vector', 'submitted'),
  entry('2', 'Contar los pares', 'passed', { block: 'Tema 2: Bucles', topics: ['bucles'] }),
  entry('3', 'Tabla de multiplicar', 'tests_failed', {
    block: 'Tema 2: Bucles',
    difficulty: 'medium',
    updatedAt: '2026-11-10T10:00:00Z',
  }),
  entry('4', 'Máximo de un vector', 'not_started', { block: 'Tema 2: Bucles' }),
  entry('5', 'Recursividad', 'in_progress', { group: ADVANCED, difficulty: 'advanced' }),
];

describe('progressSummary', () => {
  it('counts the exercises of each subject as the catalog does, and in all', () => {
    expect(progressSummary(ENTRIES, 'es')).toEqual({
      subjects: [
        {
          subject: 'Programación básica',
          group: '1.º DAM B',
          assigned: 4,
          passed: 2,
          submitted: 1,
          readyToSubmit: 1,
          toPass: 2,
          inProgress: 0,
          failing: 1,
          notStarted: 1,
        },
        {
          subject: 'Programación avanzada',
          group: '1.º DAM B',
          assigned: 1,
          passed: 0,
          submitted: 0,
          readyToSubmit: 0,
          toPass: 1,
          inProgress: 1,
          failing: 0,
          notStarted: 0,
        },
      ],
      total: {
        assigned: 5,
        passed: 2,
        submitted: 1,
        readyToSubmit: 1,
        toPass: 3,
        inProgress: 1,
        failing: 1,
        notStarted: 1,
      },
    });
  });

  it('names the subjects in the language of the interface and filters them by name', () => {
    const english = progressSummary(ENTRIES, 'en', 'basic');
    expect(english.subjects.map((each) => each.subject)).toEqual(['Basic programming']);
    expect(english.total.assigned).toBe(4);
    expect(progressSummary(ENTRIES, 'es', 'avanzáda').total.assigned).toBe(1);
    expect(progressSummary(ENTRIES, 'es', 'química').subjects).toEqual([]);
  });
});

describe('searchAssigned', () => {
  it('finds by words of the title, a topic, the block or the subject, accents and plurals aside', () => {
    expect(searchAssigned(ENTRIES, { text: 'bucle' }, 'es').map((each) => each.id)).toEqual([
      'a-2',
      'a-3',
      'a-4',
    ]);
    expect(searchAssigned(ENTRIES, { text: 'maximo vectores' }, 'es')[0].id).toBe('a-4');
    expect(searchAssigned(ENTRIES, { text: 'avanzada' }, 'es').map((each) => each.id)).toEqual([
      'a-5',
    ]);
  });

  it('filters by status, pending being anything not submitted, and by difficulty', () => {
    expect(searchAssigned(ENTRIES, { status: 'pending' }, 'es')).toHaveLength(4);
    expect(searchAssigned(ENTRIES, { status: 'tests_failed' }, 'es')).toEqual([
      {
        id: 'a-3',
        title: 'Tabla de multiplicar',
        block: 'Tema 2: Bucles',
        subject: 'Programación básica',
        status: 'tests_failed',
        difficulty: 'medium',
      },
    ]);
    expect(searchAssigned(ENTRIES, { difficulty: 'advanced' }, 'es')[0].id).toBe('a-5');
  });

  it('gives five by default, or the limit asked for, in the language of the interface', () => {
    expect(searchAssigned([...ENTRIES, ...ENTRIES], {}, 'en')).toHaveLength(5);
    const two = searchAssigned(ENTRIES, { limit: 2 }, 'en');
    expect(two.map((each) => each.title)).toEqual([
      'Suma de un vector (en)',
      'Contar los pares (en)',
    ]);
    expect(searchAssigned(ENTRIES, { text: 'de', limit: 10 }, 'es')).toEqual([]);
  });
});

describe('words of code in a search (7.4i5)', () => {
  const CODE = [
    entry('c1', 'Año bisiesto', 'not_started', { topics: ['Condicionales', 'operadores lógicos'] }),
    entry('c2', 'Contar los pares', 'not_started', { topics: ['Bucles'] }),
    entry('c3', 'Primera en mayúscula', 'not_started', { topics: ['Cadenas'] }),
    entry('c4', 'Suma', 'not_started', { topics: ['Vectores'] }),
  ];
  const ids = (text: string) => searchAssigned(CODE, { text }, 'es').map((each) => each.id);

  it('finds the topic by the word a student says, even if it is shorter than three letters', () => {
    expect(ids('if')).toEqual(['a-c1']);
    expect(ids('else')).toEqual(['a-c1']);
    expect(ids('while')).toEqual(['a-c2']);
    expect(ids('for')).toEqual(['a-c2']);
    expect(ids('arrays')).toEqual(['a-c4']);
    expect(ids('strings')).toEqual(['a-c3']);
  });

  it('opens the exercise of the topic for «if», as for «condicionales»', () => {
    expect(pickAssigned(CODE, { text: 'if' }, 'es')?.assignmentId).toBe('a-c1');
    expect(pickAssigned(CODE, { text: 'condicionales' }, 'es')?.assignmentId).toBe('a-c1');
  });

  it('leaves out the words that say nothing, however short, and a single letter', () => {
    expect(ids('un if de')).toEqual(['a-c1']);
    expect(ids('de la')).toEqual([]);
    expect(ids('x')).toEqual([]);
  });
});

describe('findAssigned', () => {
  it('finds the exercise the catalog suggests with next', () => {
    expect(findAssigned(ENTRIES, 'next', 'es')?.assignmentId).toBe('a-3');
    expect(findAssigned([ENTRIES[0]], 'next', 'es')).toBeNull();
  });

  it('finds by the id of the assignment or of the exercise', () => {
    expect(findAssigned(ENTRIES, 'a-4', 'es')?.assignmentId).toBe('a-4');
    expect(findAssigned(ENTRIES, '5', 'es')?.assignmentId).toBe('a-5');
  });

  it('finds by a difficulty the first one of it still to pass (7.4k2)', () => {
    expect(findAssigned(ENTRIES, 'advanced', 'es')?.assignmentId).toBe('a-5');
    expect(findAssigned(ENTRIES, 'medium', 'es')?.assignmentId).toBe('a-3');
    expect(findAssigned(ENTRIES, 'extension', 'es')).toBeNull();
    const passed = ENTRIES.map((each) => ({ ...each, status: 'submitted' as const }));
    expect(findAssigned(passed, 'advanced', 'es')?.assignmentId).toBe('a-5');
  });

  it('finds by words, the pending ones before the submitted', () => {
    expect(findAssigned(ENTRIES, 'vector', 'es')?.assignmentId).toBe('a-4');
    expect(findAssigned(ENTRIES, 'suma vector', 'es')?.assignmentId).toBe('a-1');
    expect(findAssigned(ENTRIES, 'química', 'es')).toBeNull();
  });
});

describe('ofSubject', () => {
  it('keeps the exercises of the subjects whose name has the words, without accents', () => {
    expect(ofSubject(ENTRIES, 'avanzada', 'es').map((each) => each.assignmentId)).toEqual(['a-5']);
    expect(ofSubject(ENTRIES, 'PROGRAMACION basica', 'es')).toHaveLength(4);
    expect(ofSubject(ENTRIES, 'basic programming', 'en')).toHaveLength(4);
    expect(ofSubject(ENTRIES, 'química', 'es')).toEqual([]);
  });
});

describe('pickAssigned', () => {
  const pick = (choice: Parameters<typeof pickAssigned>[1]) =>
    pickAssigned(ENTRIES, choice, 'es')?.assignmentId ?? null;

  it('combines a topic and a difficulty, the first match still to pass', () => {
    expect(pick({ text: 'bucles' })).toBe('a-3');
    expect(pick({ text: 'bucles', difficulty: 'medium' })).toBe('a-3');
    expect(pick({ difficulty: 'advanced' })).toBe('a-5');
    expect(pick({ text: 'bucles', difficulty: 'advanced' })).toBeNull();
    const passed = ENTRIES.map((each) => ({ ...each, status: 'submitted' as const }));
    expect(pickAssigned(passed, { difficulty: 'medium' }, 'es')?.assignmentId).toBe('a-3');
  });

  it('finds the exercise named, of the difficulty given', () => {
    expect(pick({ exercise: 'vector' })).toBe('a-4');
    expect(pick({ exercise: 'vector', difficulty: 'initial' })).toBe('a-4');
    expect(pick({ exercise: 'recursividad', difficulty: 'initial' })).toBeNull();
  });

  it('opens the one the catalog suggests without anything else', () => {
    expect(pick({})).toBe('a-3');
    expect(pickAssigned([], {}, 'es')).toBeNull();
  });
});
