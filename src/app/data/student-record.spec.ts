import type { Attempt, StoredAttemptStatus } from './attempt';
import type { ClassBlock, Exercise } from './exercise';
import { SEED } from './mock/fixtures/seed';
import type { ProcessEvent } from './process-event';
import { testEvents } from './process-event-testing';
import {
  type StudentAssignmentSource,
  type StudentGroupSource,
  type StudentRecordSource,
  studentRecordOf,
} from './student-record';

const NOW = '2026-11-20T10:00:00.000Z';
const STARTED = '2026-11-02T09:00:00.000Z';
const T0 = Date.parse(STARTED);
const MINUTE = 60_000;
const STUDENT = { id: 's1', name: 'Hugo' };

function exercise(id: string, maxRepeatedFailures = 3): Exercise {
  return { ...SEED.exercises[0], id, title: id, maxRepeatedFailures };
}

function block(id: string, position: number, changes: Partial<ClassBlock> = {}): ClassBlock {
  return {
    ...SEED.classBlocks[0],
    id,
    groupId: 'g1',
    position,
    title: id,
    isHidden: false,
    opensAt: null,
    ...changes,
  };
}

function assignment(
  id: string,
  blockId: string,
  position: number,
  changes: Partial<StudentAssignmentSource> = {},
): StudentAssignmentSource {
  return {
    id,
    blockId,
    position,
    isHidden: false,
    dueAt: null,
    exercise: exercise(`e-${id}`),
    ...changes,
  };
}

function group(changes: Partial<StudentGroupSource> = {}): StudentGroupSource {
  return {
    id: 'g1',
    name: '1.º DAW A',
    label: null,
    schoolYear: '2026/27',
    subject: SEED.subjects[0],
    blocks: [block('b1', 1)],
    assignments: [assignment('x1', 'b1', 1)],
    ...changes,
  };
}

let nextId = 0;

function attempt(
  assignmentId: string,
  status: StoredAttemptStatus,
  changes: Partial<Attempt> = {},
): Attempt {
  return {
    id: `a${++nextId}`,
    exerciseId: 'e',
    userId: STUDENT.id,
    assignmentId,
    number: 1,
    currentCode: '',
    finalCode: null,
    status,
    startedAt: STARTED,
    finishedAt: null,
    updatedAt: STARTED,
    ...changes,
  };
}

function source(changes: Partial<StudentRecordSource> = {}): StudentRecordSource {
  return {
    student: STUDENT,
    groups: [group()],
    attempts: [],
    events: [],
    interactions: [],
    now: NOW,
    ...changes,
  };
}

/** Runs of `attemptId` failing test `t1` `times` in a row. */
function failures(attemptId: string, times: number): ProcessEvent[] {
  return Array.from({ length: times }, (_, index) =>
    testEvents.run(attemptId, T0 + index * MINUTE, ['t1']),
  );
}

describe('studentRecordOf', () => {
  it('gives the student and, of each group, its blocks in order with their exercises in order', () => {
    const record = studentRecordOf(
      source({
        groups: [
          group({
            blocks: [block('b2', 2), block('b1', 1)],
            assignments: [
              assignment('x3', 'b2', 1),
              assignment('x2', 'b1', 2),
              assignment('x1', 'b1', 1),
            ],
          }),
        ],
      }),
    );

    expect(record.student).toEqual(STUDENT);
    expect(
      record.groups[0].blocks.map(({ block, exercises }) => [
        block.id,
        exercises.map((entry) => entry.assignmentId),
      ]),
    ).toEqual([
      ['b1', ['x1', 'x2']],
      ['b2', ['x3']],
    ]);
    expect(record.groups[0]).toMatchObject({
      id: 'g1',
      name: '1.º DAW A',
      label: null,
      schoolYear: '2026/27',
      lastAt: null,
    });
  });

  it('sorts the groups as the pickers do: the most recent year first, then by name', () => {
    const record = studentRecordOf(
      source({
        groups: [
          group({ id: 'old', schoolYear: '2025/26' }),
          group({ id: 'b', name: '1.º DAW B' }),
          group({ id: 'a', name: '1.º DAW A' }),
        ],
      }),
    );

    expect(record.groups.map(({ id }) => id)).toEqual(['a', 'b', 'old']);
  });

  it('leaves out what the student does not see unless they worked on it, and empty blocks', () => {
    const worked = attempt('x2', 'in_progress');
    const record = studentRecordOf(
      source({
        groups: [
          group({
            blocks: [
              block('b1', 1),
              block('hidden', 2, { isHidden: true }),
              block('later', 3, { opensAt: '2026-12-01T00:00:00.000Z' }),
              block('opened', 4, { opensAt: '2026-11-01T00:00:00.000Z' }),
              block('empty', 5),
            ],
            assignments: [
              assignment('x1', 'b1', 1, { isHidden: true }),
              assignment('x2', 'b1', 2, { isHidden: true }),
              assignment('x3', 'hidden', 1),
              assignment('x4', 'later', 1),
              assignment('x5', 'opened', 1),
            ],
          }),
        ],
        attempts: [worked],
      }),
    );

    expect(
      record.groups[0].blocks.map(({ block, exercises }) => [
        block.id,
        exercises.map((entry) => entry.assignmentId),
      ]),
    ).toEqual([
      ['b1', ['x2']],
      ['opened', ['x5']],
    ]);
  });

  it('takes the attempt that counts and counts the practice after it', () => {
    const first = attempt('x1', 'submitted', {
      finishedAt: '2026-11-02T09:30:00.000Z',
      updatedAt: '2026-11-02T09:30:00.000Z',
    });
    const practice = attempt('x1', 'in_progress', {
      number: 2,
      updatedAt: '2026-11-05T09:00:00.000Z',
    });
    const record = studentRecordOf(
      source({
        attempts: [practice, first],
        events: [testEvents.hint(practice.id, T0), testEvents.run(practice.id, T0)],
      }),
    );

    const [entry] = record.groups[0].blocks[0].exercises;
    expect(entry.repetitions).toBe(1);
    expect(entry.attempt).toEqual({
      id: first.id,
      status: 'submitted',
      startedAt: STARTED,
      updatedAt: '2026-11-02T09:30:00.000Z',
      finishedAt: '2026-11-02T09:30:00.000Z',
      runs: 0,
      hints: 0,
      hintLevel: null,
      unhelpful: 0,
      stuck: false,
      pastedChars: 0,
      helpRequests: 0,
      absences: 0,
      awayMs: 0,
    });
    expect(record.groups[0].lastAt).toBe('2026-11-05T09:00:00.000Z');
  });

  it('reads the process of the attempt that counts: runs, hints, pastes and calls', () => {
    const counted = attempt('x1', 'tests_failed');
    const other = attempt('x2', 'in_progress');
    const record = studentRecordOf(
      source({
        groups: [group({ assignments: [assignment('x1', 'b1', 1), assignment('x2', 'b1', 2)] })],
        attempts: [counted, other],
        events: [
          testEvents.run(counted.id, T0),
          testEvents.run(counted.id, T0 + MINUTE, ['t2']),
          testEvents.hint(counted.id, T0, 1),
          testEvents.hint(counted.id, T0, 3),
          testEvents.hint(counted.id, T0, 2),
          testEvents.paste(counted.id, T0, 120),
          testEvents.paste(counted.id, T0, 30),
          testEvents.helpRequested(counted.id, T0),
          testEvents.focusLost(counted.id, T0),
          testEvents.focusGained(counted.id, T0 + MINUTE, 90_000),
          testEvents.focusGained(counted.id, T0 + 2 * MINUTE, 30_000),
          testEvents.hint(other.id, T0),
        ],
      }),
    );

    expect(record.groups[0].blocks[0].exercises[0].attempt).toMatchObject({
      runs: 2,
      hints: 3,
      hintLevel: 3,
      pastedChars: 150,
      helpRequests: 1,
      absences: 2,
      awayMs: 120_000,
      stuck: false,
    });
    expect(record.groups[0].blocks[0].exercises[1].attempt).toMatchObject({
      runs: 0,
      hints: 1,
      hintLevel: 1,
    });
  });

  it('marks as stuck an attempt that failed one same test as often as its exercise allows', () => {
    const stuck = attempt('x1', 'submitted');
    const almost = attempt('x2', 'tests_failed');
    const record = studentRecordOf(
      source({
        groups: [
          group({
            assignments: [
              assignment('x1', 'b1', 1, { exercise: exercise('e1', 3) }),
              assignment('x2', 'b1', 2, { exercise: exercise('e2', 3) }),
            ],
          }),
        ],
        attempts: [stuck, almost],
        events: [...failures(stuck.id, 3), ...failures(almost.id, 2)],
      }),
    );

    expect(record.groups[0].blocks[0].exercises.map((entry) => entry.attempt?.stuck)).toEqual([
      true,
      false,
    ]);
  });

  it('leaves an exercise without attempts at null and keeps its due date', () => {
    const record = studentRecordOf(
      source({
        groups: [group({ assignments: [assignment('x1', 'b1', 1, { dueAt: NOW })] })],
        attempts: [attempt('elsewhere', 'in_progress')],
      }),
    );

    expect(record.groups[0].blocks[0].exercises[0]).toMatchObject({
      attempt: null,
      repetitions: 0,
      dueAt: NOW,
    });
    expect(record.groups[0].lastAt).toBeNull();
  });
});
