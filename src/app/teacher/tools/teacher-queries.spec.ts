import { ToolError } from '../../core/tools/app-tool';
import { testEvents } from '../../data/process-event-testing';
import type { GroupHistory } from '../../data/stats-service';
import { blockStats, deadlineStats, exerciseStats, someStudents } from '../history/history-testing';
import {
  ago,
  GROUP_EXERCISES,
  GROUPS,
  NOW,
  testAttempt,
  testInteraction,
  testSnapshot,
} from '../live/live-testing';
import {
  recordAttempt,
  recordBlockOf,
  recordExercise,
  recordGroup,
  studentRecord,
} from '../student-record/student-record-testing';
import {
  blockProgressOf,
  groupLabel,
  matchesWords,
  pickOne,
  stuckOf,
  studentSummaryOf,
  teacherGroupsOf,
} from './teacher-queries';

const TODAY = new Date();

const PAST_GROUP = { ...GROUPS[0], id: 'g0', schoolYear: '2020/21' };

describe('matchesWords', () => {
  it('finds every word, without accents nor capitals, whole or as the start of a word', () => {
    expect(matchesWords('1.º DAW A · Programación básica', 'daw a')).toBe(true);
    expect(matchesWords('1.º DAW A · Programación básica', 'progra')).toBe(true);
    expect(matchesWords('Álvaro Gómez', 'alvaro')).toBe(true);
  });

  it('does not take a short word as the start of a longer one, nor a missing word', () => {
    expect(matchesWords('1.º DAW A', 'da')).toBe(false);
    expect(matchesWords('1.º DAM B', 'daw')).toBe(false);
    expect(matchesWords('Bucles', '   ')).toBe(false);
  });
});

describe('pickOne', () => {
  const items = [
    { id: 'b1', title: 'Bucles' },
    { id: 'b2', title: 'Bucles anidados' },
    { id: 'b3', title: 'Funciones' },
  ];
  const pick = (query: string) =>
    pickOne(items, query, { id: (item) => item.id, text: (item) => item.title, what: 'block' });

  it('takes an id first, then the only match, then the one named exactly', () => {
    expect(pick('b3')).toBe(items[2]);
    expect(pick('anidados')).toBe(items[1]);
    expect(pick('bucles')).toBe(items[0]);
  });

  it('says what it could not find, and the options when several match', () => {
    expect(() => pick('arrays')).toThrow(new ToolError('No block matches «arrays»'));
    const several = [...items, { id: 'b4', title: 'Bucles: repaso' }];
    expect(() =>
      pickOne(several, 'bucl', {
        id: (item) => item.id,
        text: (item) => item.title,
        what: 'block',
      }),
    ).toThrow(
      new ToolError(
        'Several blocks match «bucl»: Bucles, Bucles anidados, Bucles: repaso. Say which one.',
      ),
    );
  });
});

describe('teacherGroupsOf', () => {
  it("gives this year's groups with their blocks, and the past ones only when asked", () => {
    const groups = [GROUPS[0], PAST_GROUP];

    expect(teacherGroupsOf(groups, 'es', TODAY, false)).toEqual([
      {
        id: 'g1',
        name: '1.º DAW A · Programación básica',
        schoolYear: GROUPS[0].schoolYear,
        current: true,
        examMode: false,
        blocks: [
          { id: 'b1', title: 'b1', visible: true },
          { id: 'b2', title: 'b2', visible: true },
        ],
      },
    ]);
    expect(
      teacherGroupsOf(groups, 'en', TODAY, true).map((group) => [group.name, group.current]),
    ).toEqual([
      ['1.º DAW A · Basic programming', true],
      ['1.º DAW A · Basic programming', false],
    ]);
  });

  it('names a split with its label, after the subject', () => {
    expect(groupLabel({ ...GROUPS[0], label: 'Desdoble' }, 'es')).toBe(
      '1.º DAW A · Programación básica · Desdoble',
    );
  });
});

describe('stuckOf', () => {
  it('gives the queue of the live panel, the longest waiting first within a reason', () => {
    const snapshot = testSnapshot({
      exercises: GROUP_EXERCISES,
      attempts: [
        testAttempt('a-ana', 'ana', { status: 'tests_failed', updatedAt: ago(2) }),
        testAttempt('a-bea', 'bea', { assignmentId: 'as3', updatedAt: ago(1) }),
        testAttempt('a-cai', 'cai', { updatedAt: ago(1) }),
      ],
      events: [
        // Ana fails the same test three runs in a row, without asking for hints
        testEvents.run('a-ana', ago(12), ['e1-t2']),
        testEvents.run('a-ana', ago(8), ['e1-t2']),
        testEvents.run('a-ana', ago(2), ['e1-t2']),
        // Bea called the teacher, Cai is working
        testEvents.helpRequested('a-bea', ago(6), 'statement'),
        testEvents.run('a-cai', ago(1), []),
      ],
    });

    expect(stuckOf(GROUPS[0], snapshot, NOW, 'es')).toEqual({
      group: '1.º DAW A · Programación básica',
      groupId: 'g1',
      students: [
        {
          student: 'Bea',
          studentId: 'bea',
          exercise: expect.any(String),
          block: 'b2',
          reason: { kind: 'called', reason: 'statement' },
          waitingMinutes: 6,
          attemptId: 'a-bea',
        },
        {
          student: 'Ana',
          studentId: 'ana',
          exercise: 'Contar números pares',
          block: 'b1',
          reason: { kind: 'stuck_failures', failures: 3, askedForHints: false },
          waitingMinutes: 2,
          attemptId: 'a-ana',
        },
      ],
    });
  });

  it('gives the figures of each reason, and nobody when nobody needs the teacher', () => {
    const snapshot = testSnapshot({
      attempts: [testAttempt('a-ana', 'ana', { updatedAt: ago(1) })],
      interactions: [1, 2].map((minutes) =>
        testInteraction('a-ana', ago(minutes), {
          trigger: 'question',
          studentMessage: 'No sé cómo seguir',
        }),
      ),
    });
    const [ana] = stuckOf(GROUPS[0], snapshot, NOW, 'es').students;

    expect(ana.reason).toEqual({ kind: 'chat_stuck', messages: 2 });
    expect(stuckOf(GROUPS[0], testSnapshot(), NOW, 'es').students).toEqual([]);
  });

  it('serves first who called first, and leaves out the title of a block the group lost', () => {
    const snapshot = testSnapshot({
      attempts: [
        testAttempt('a-ana', 'ana', { updatedAt: ago(1) }),
        testAttempt('a-bea', 'bea', { updatedAt: ago(1) }),
      ],
      events: [
        testEvents.helpRequested('a-ana', ago(3)),
        testEvents.helpRequested('a-bea', ago(7)),
      ],
    });
    const students = stuckOf(GROUPS[1], snapshot, NOW, 'es').students;

    expect(students.map(({ student, block }) => [student, block])).toEqual([
      ['Bea', ''],
      ['Ana', ''],
    ]);
  });
});

describe('blockProgressOf', () => {
  const history: GroupHistory = {
    students: 20,
    progress: [],
    blocks: [
      blockStats('b1', {
        medianSeconds: 630,
        stuck: someStudents(1),
        exercises: [exerciseStats('Pares', { hints: 15, stuck: someStudents(1) })],
      }),
      blockStats('b2', {
        block: { ...blockStats('b2').block, isHidden: true },
        attempts: 0,
        activeStudents: 0,
        hints: 0,
        solved: 0,
        medianSeconds: null,
      }),
    ],
    deadlines: [
      deadlineStats('b1', '2026-10-10T21:59:00.000Z', {
        onTime: 30,
        late: 2,
        missing: [{ student: { id: 's9', name: 'Alumno 9' }, pending: 2 }],
      }),
      deadlineStats('b2', '2026-11-10T21:59:00.000Z'),
    ],
  };

  it('gives every block in short, as the table of the history', () => {
    expect(blockProgressOf('1.º DAW A · Programación básica', history, 'es')).toEqual({
      group: '1.º DAW A · Programación básica',
      students: 20,
      blocks: [
        {
          id: 'b1',
          title: 'b1',
          visible: true,
          activeStudents: 20,
          representative: true,
          solvedPercent: 75,
          hintsPerExercise: 0.5,
          medianMinutes: 11,
          stuck: ['Alumno 1'],
        },
        {
          id: 'b2',
          title: 'b2',
          visible: false,
          activeStudents: 0,
          representative: false,
          solvedPercent: 0,
          hintsPerExercise: 0,
          medianMinutes: null,
          stuck: [],
        },
      ],
    });
  });

  it('gives one block with its exercises and its due dates', () => {
    const [block] = blockProgressOf('1.º DAW A', history, 'es', 'b1').blocks;

    expect(block.exercises).toEqual([
      {
        title: 'Pares',
        activeStudents: 20,
        solved: 15,
        hintsPerExercise: 0.8,
        medianMinutes: 10,
        stuck: ['Alumno 1'],
      },
    ]);
    expect(block.deadlines).toEqual([
      {
        dueAt: '2026-10-10T21:59:00.000Z',
        exercises: 2,
        onTime: 30,
        late: 2,
        missing: [{ student: 'Alumno 9', pending: 2 }],
      },
    ]);
  });
});

describe('studentSummaryOf', () => {
  it('gives each group of the student with its progress, trend, patterns and blocks', () => {
    const record = studentRecord([
      recordGroup({
        blocks: [
          recordBlockOf('Tema 1', [
            recordExercise('Tabla', recordAttempt('t1', { hints: 0 })),
            recordExercise('Pares', recordAttempt('t2', { status: 'tests_failed', stuck: true })),
          ]),
          recordBlockOf('Tema 2', [
            recordExercise('Bucle', recordAttempt('t3', { hints: 3, hintLevel: 3 })),
            recordExercise('Vacío', null),
          ]),
        ],
      }),
    ]);

    expect(studentSummaryOf(record, 'es')).toEqual({
      student: 'Hugo Sánchez',
      studentId: 'u-hugo',
      groups: [
        {
          group: '1.º DAW A · Programación básica',
          groupId: 'g1',
          schoolYear: '2026/27',
          lastWorkedAt: '2026-10-06T08:30:00.000Z',
          exercises: {
            total: 4,
            solved: 2,
            submitted: 2,
            passed: 0,
            failing: 1,
            inProgress: 0,
            notStarted: 1,
          },
          hintTrend: { kind: 'rising', first: 0.5, last: 3 },
          patterns: [
            { kind: 'stuck', exercises: ['Pares'] },
            { kind: 'top_hint', exercises: ['Bucle'] },
          ],
          blocks: [
            { title: 'Tema 1', exercises: 2, started: 2, solved: 1, hints: 1, runs: 6 },
            { title: 'Tema 2', exercises: 2, started: 1, solved: 1, hints: 3, runs: 3 },
          ],
        },
      ],
    });
  });

  it('gives no trend with a single block started', () => {
    expect(studentSummaryOf(studentRecord(), 'es').groups[0].hintTrend).toBeNull();
  });
});
