import { TestBed } from '@angular/core/testing';

import type { Database } from './database.types';
import { SupabaseStatsService } from './supabase-stats-service';
import {
  blockRow,
  eventRow,
  exerciseRow,
  FakeSupabaseServer,
  provideFakeSupabase,
  subjectRow,
} from './supabase-testing';

type Functions = Database['public']['Functions'];
type WorkRow = Functions['group_work_stats']['Returns'][number];
type DeadlineRow = Functions['group_deadline_stats']['Returns'][number];
type StudentRow = Functions['group_student_attempts']['Returns'][number];

function workRow(overrides: Partial<WorkRow> = {}): WorkRow {
  return {
    id: 'block-1',
    block_id: 'block-1',
    is_block: true,
    students: 24,
    assignments: 1,
    attempts: 20,
    active_students: 18,
    hints: 12,
    solved: 15,
    median_seconds: 540,
    stuck_student_ids: [],
    ...overrides,
  };
}

function deadlineRow(overrides: Partial<DeadlineRow> = {}): DeadlineRow {
  return {
    block_id: 'block-1',
    due_at: '2026-11-06 22:59:00+00',
    assignments: 2,
    on_time: 30,
    last_hours: 4,
    late: 1,
    missing_ids: [],
    missing_names: [],
    missing_pending: [],
    ...overrides,
  };
}

function studentRow(overrides: Partial<StudentRow> = {}): StudentRow {
  return {
    student_id: 'u-ana',
    student_name: 'Ana López',
    assignment_ids: [],
    attempt_ids: [],
    statuses: [],
    started_ats: [],
    updated_ats: [],
    ...overrides,
  };
}

describe('SupabaseStatsService', () => {
  let server: FakeSupabaseServer;
  let service: SupabaseStatsService;

  beforeEach(() => {
    server = new FakeSupabaseServer();
    TestBed.configureTestingModule({
      providers: [SupabaseStatsService, provideFakeSupabase(server)],
    });
    service = TestBed.inject(SupabaseStatsService);
  });

  /** The blocks of the group with their exercises, and the three functions. */
  function answer(
    blocks: unknown[],
    work: readonly WorkRow[] = [],
    deadlines: readonly DeadlineRow[] = [],
    students: readonly StudentRow[] = [],
  ): void {
    server
      .on('GET', '/rest/v1/class_block', { body: blocks })
      .on('POST', '/rest/v1/rpc/group_work_stats', { body: work })
      .on('POST', '/rest/v1/rpc/group_deadline_stats', { body: deadlines })
      .on('POST', '/rest/v1/rpc/group_student_attempts', { body: students });
  }

  it('reads the blocks of the group in order and asks the three functions for it', async () => {
    answer([]);

    await service.groupHistory('daw');

    const [blocks] = server.sentTo('GET', '/rest/v1/class_block');
    expect(blocks.params.get('group_id')).toBe('eq.daw');
    expect(blocks.params.get('order')).toBe('position.asc');
    expect(blocks.params.get('exercise_assignment.order')).toBe('position.asc');
    expect(server.sentTo('POST', '/rest/v1/rpc/group_work_stats')[0].body).toEqual({
      target_group_id: 'daw',
    });
    expect(server.sentTo('POST', '/rest/v1/rpc/group_deadline_stats')[0].body).toEqual({
      target_group_id: 'daw',
    });
    expect(server.sentTo('POST', '/rest/v1/rpc/group_student_attempts')[0].body).toEqual({
      target_group_id: 'daw',
    });
  });

  it('gives each block its figures and those of the exercises that count, in order', async () => {
    answer(
      [
        {
          ...blockRow(),
          exercise_assignment: [
            { id: 'a-1', exercise: exerciseRow() },
            { id: 'a-hidden', exercise: exerciseRow({ id: 'exercise-hidden' }) },
            { id: 'a-2', exercise: exerciseRow({ id: 'exercise-2' }) },
          ],
        },
        { ...blockRow({ id: 'block-2', position: 2 }), exercise_assignment: [] },
      ],
      [
        workRow({ assignments: 2 }),
        workRow({ id: 'a-1', is_block: false, attempts: 12, median_seconds: 0 }),
        workRow({ id: 'a-2', is_block: false, attempts: 8 }),
        workRow({ id: 'block-2', block_id: 'block-2', assignments: 0, attempts: 0 }),
      ],
    );

    const history = await service.groupHistory('daw');

    expect(history.students).toBe(24);
    expect(history.blocks.map(({ block }) => block.id)).toEqual(['block-1', 'block-2']);
    expect(history.blocks[0]).toMatchObject({
      block: { title: 'Tema 1: Bucles', position: 1 },
      assignments: 2,
      attempts: 20,
      activeStudents: 18,
      hints: 12,
      solved: 15,
      medianSeconds: 540,
      stuck: [],
    });
    expect(history.blocks[0].exercises).toEqual([
      expect.objectContaining({
        assignmentId: 'a-1',
        exercise: expect.objectContaining({ id: 'exercise-1' }),
        attempts: 12,
        medianSeconds: null,
      }),
      expect.objectContaining({
        assignmentId: 'a-2',
        exercise: expect.objectContaining({ id: 'exercise-2' }),
        attempts: 8,
      }),
    ]);
    expect(history.blocks[1]).toMatchObject({ assignments: 0, attempts: 0, exercises: [] });
  });

  it('names who got stuck with the names of the students, by name', async () => {
    answer(
      [{ ...blockRow(), exercise_assignment: [] }],
      [workRow({ stuck_student_ids: ['u-bea', 'u-new', 'u-ana'] })],
      [],
      [
        studentRow(),
        studentRow({ student_id: 'u-bea', student_name: 'Bea Gil' }),
        studentRow({ student_id: 'u-other', student_name: 'Carla Ruiz' }),
      ],
    );

    const [stats] = (await service.groupHistory('daw')).blocks;

    // A student enrolled between the requests has no name yet
    expect(stats.stuck).toEqual([
      { id: 'u-ana', name: 'Ana López' },
      { id: 'u-bea', name: 'Bea Gil' },
    ]);
  });

  it('gives a block without figures, created meanwhile, everything at zero', async () => {
    answer([{ ...blockRow(), exercise_assignment: [{ id: 'a-1', exercise: exerciseRow() }] }]);

    const [stats] = (await service.groupHistory('daw')).blocks;

    expect(stats).toEqual({
      block: expect.objectContaining({ id: 'block-1' }),
      assignments: 0,
      firstAt: null,
      lastAt: null,
      attempts: 0,
      activeStudents: 0,
      hints: 0,
      solved: 0,
      medianSeconds: null,
      stuck: [],
      exercises: [],
    });
  });

  it('gives each due date its submissions and who is missing, by name', async () => {
    answer(
      [
        { ...blockRow(), exercise_assignment: [] },
        { ...blockRow({ id: 'block-2', position: 2 }), exercise_assignment: [] },
      ],
      [workRow()],
      [
        deadlineRow({ block_id: 'block-2', due_at: '2026-11-06 22:59:00+00' }),
        deadlineRow({
          missing_ids: ['u-alex', 'u-adrian'],
          missing_names: ['Álex Ruiz', 'Adrián López'],
          missing_pending: [2, 1],
        }),
        deadlineRow({ due_at: '2026-10-30 22:59:00+00' }),
      ],
    );

    const { deadlines } = await service.groupHistory('daw');

    expect(deadlines.map(({ blockId, dueAt }) => [blockId, dueAt])).toEqual([
      ['block-1', '2026-10-30T22:59:00.000Z'],
      ['block-1', '2026-11-06T22:59:00.000Z'],
      ['block-2', '2026-11-06T22:59:00.000Z'],
    ]);
    expect(deadlines[1]).toEqual({
      blockId: 'block-1',
      dueAt: '2026-11-06T22:59:00.000Z',
      assignments: 2,
      onTime: 30,
      lastHours: 4,
      late: 1,
      missing: [
        { student: { id: 'u-adrian', name: 'Adrián López' }, pending: 1 },
        { student: { id: 'u-alex', name: 'Álex Ruiz' }, pending: 2 },
      ],
    });
  });

  it('counts no students in a group without blocks', async () => {
    answer([]);

    expect(await service.groupHistory('daw')).toEqual({
      students: 0,
      progress: [],
      blocks: [],
      deadlines: [],
    });
  });

  it('gives each student the attempts that count of theirs, by name', async () => {
    answer(
      [{ ...blockRow(), exercise_assignment: [{ id: 'a-1', exercise: exerciseRow() }] }],
      [workRow()],
      [],
      [
        studentRow({ student_id: 'u-bruno', student_name: 'Bruno Gil' }),
        studentRow({
          assignment_ids: ['a-1'],
          attempt_ids: ['t-1'],
          statuses: ['submitted'],
          started_ats: ['2026-10-06 08:05:00+00'],
          updated_ats: ['2026-10-06 08:20:00+00'],
        }),
      ],
    );

    const { progress } = await service.groupHistory('daw');

    expect(progress).toEqual([
      {
        student: { id: 'u-ana', name: 'Ana López' },
        attempts: [{ assignmentId: 'a-1', attemptId: 't-1', status: 'submitted' }],
      },
      { student: { id: 'u-bruno', name: 'Bruno Gil' }, attempts: [] },
    ]);
  });

  it('dates each block from the first attempt opened to the last one changed', async () => {
    answer(
      [
        {
          ...blockRow(),
          exercise_assignment: [
            { id: 'a-1', exercise: exerciseRow() },
            { id: 'a-2', exercise: exerciseRow({ id: 'exercise-2' }) },
          ],
        },
        { ...blockRow({ id: 'block-2', position: 2 }), exercise_assignment: [] },
      ],
      [workRow(), workRow({ id: 'block-2', block_id: 'block-2', attempts: 0 })],
      [],
      [
        studentRow({
          assignment_ids: ['a-1', 'a-2'],
          attempt_ids: ['t-1', 't-2'],
          statuses: ['submitted', 'in_progress'],
          started_ats: ['2026-10-06 08:05:00+00', '2026-10-07 09:00:00+00'],
          updated_ats: ['2026-10-06 08:20:00+00', '2026-10-13 10:00:00+00'],
        }),
        studentRow({
          student_id: 'u-bruno',
          student_name: 'Bruno Gil',
          assignment_ids: ['a-1'],
          attempt_ids: ['t-3'],
          statuses: ['passed'],
          started_ats: ['2026-10-05 11:00:00+00'],
          updated_ats: ['2026-10-05 11:30:00+00'],
        }),
      ],
    );

    const { blocks } = await service.groupHistory('daw');

    expect(blocks.map(({ firstAt, lastAt }) => [firstAt, lastAt])).toEqual([
      ['2026-10-05T11:00:00.000Z', '2026-10-13T10:00:00.000Z'],
      [null, null],
    ]);
  });

  it('answers not_found for a group the user does not teach', async () => {
    answer([]);
    server.on('POST', '/rest/v1/rpc/group_work_stats', {
      status: 404,
      body: { code: 'P0002', message: 'Group not found' },
    });

    await expect(service.groupHistory('dam')).rejects.toMatchObject({ kind: 'not_found' });
  });

  it('answers not_found when only the due dates fail', async () => {
    answer([{ ...blockRow(), exercise_assignment: [] }], [workRow()]);
    server.on('POST', '/rest/v1/rpc/group_deadline_stats', {
      status: 404,
      body: { code: 'P0002', message: 'Group not found' },
    });

    await expect(service.groupHistory('dam')).rejects.toMatchObject({ kind: 'not_found' });
  });

  it('answers network without a network', async () => {
    server.offline();

    await expect(service.groupHistory('daw')).rejects.toMatchObject({ kind: 'network' });
  });

  describe('latestGroupId', () => {
    it('is the group of the attempt the user reads that changed last', async () => {
      server.on('GET', '/rest/v1/attempt', {
        body: { exercise_assignment: { group_id: 'daw' } },
      });

      expect(await service.latestGroupId()).toBe('daw');

      const [request] = server.sentTo('GET', '/rest/v1/attempt');
      expect(request.params.get('order')).toBe('updated_at.desc');
      expect(request.params.get('limit')).toBe('1');
    });

    it('is null without attempts', async () => {
      server.on('GET', '/rest/v1/attempt', { body: null });

      expect(await service.latestGroupId()).toBeNull();
    });

    it('answers network without a network', async () => {
      server.offline();

      await expect(service.latestGroupId()).rejects.toMatchObject({ kind: 'network' });
    });
  });

  describe('studentRecord', () => {
    const groupRow = {
      class_group: {
        id: 'daw',
        label: null,
        school_class: { name: '1.º DAW A', school_year: '2026/27' },
        subject: subjectRow(),
        class_block: [blockRow({ id: 'b2', position: 2 }), blockRow({ id: 'b1', position: 1 })],
        exercise_assignment: [
          {
            id: 'x2',
            block_id: 'b2',
            position: 1,
            is_hidden: false,
            due_at: '2026-11-06 22:59:00+00',
            exercise: exerciseRow({ id: 'e2' }),
          },
          {
            id: 'x1',
            block_id: 'b1',
            position: 1,
            is_hidden: false,
            due_at: null,
            exercise: exerciseRow({ id: 'e1' }),
          },
        ],
      },
    };
    const attemptRow = {
      id: 'attempt-1',
      assignment_id: 'x1',
      number: 1,
      status: 'submitted',
      started_at: '2026-11-02 09:00:00+00',
      updated_at: '2026-11-02 09:30:00+00',
      finished_at: '2026-11-02 09:30:00+00',
      process_event: [
        eventRow({ attempt_id: 'attempt-1', type: 'hint_requested', detail: { level: 2 } }),
        eventRow({ attempt_id: 'attempt-1', type: 'paste', detail: { length: 80 } }),
      ],
      // What the student said of the answers of the tutor («¿Te ha ayudado?», 7.4i4)
      tutor_interaction: [
        { attempt_id: 'attempt-1', helpful: false },
        { attempt_id: 'attempt-1', helpful: null },
      ],
    };

    function answerRecord(user: unknown, groups: unknown[] = [groupRow]): void {
      server
        .on('GET', '/rest/v1/app_user', { body: user })
        .on('GET', '/rest/v1/enrollment', { body: groups })
        .on('GET', '/rest/v1/attempt', { body: [attemptRow] });
    }

    it('reads the student, their groups and their attempts with the rules of the mock data', async () => {
      answerRecord({ id: 'u-hugo', name: 'Hugo Sánchez', role: 'student' });

      const record = await service.studentRecord('u-hugo');

      expect(record.student).toEqual({ id: 'u-hugo', name: 'Hugo Sánchez' });
      const [group] = record.groups;
      expect(group).toMatchObject({
        id: 'daw',
        name: '1.º DAW A',
        label: null,
        schoolYear: '2026/27',
        subject: { id: subjectRow().id },
        lastAt: '2026-11-02T09:30:00.000Z',
      });
      expect(group.blocks.map(({ block }) => block.id)).toEqual(['b1', 'b2']);
      expect(group.blocks[1].exercises[0]).toMatchObject({
        assignmentId: 'x2',
        dueAt: '2026-11-06T22:59:00.000Z',
        attempt: null,
      });
      expect(group.blocks[0].exercises[0].attempt).toMatchObject({
        id: 'attempt-1',
        status: 'submitted',
        startedAt: '2026-11-02T09:00:00.000Z',
        finishedAt: '2026-11-02T09:30:00.000Z',
        hints: 1,
        hintLevel: 2,
        unhelpful: 1,
        pastedChars: 80,
      });
    });

    it('asks for that student only, and for their attempts at assignments', async () => {
      answerRecord({ id: 'u-hugo', name: 'Hugo Sánchez', role: 'student' });

      await service.studentRecord('u-hugo');

      expect(server.sentTo('GET', '/rest/v1/app_user')[0].params.get('id')).toBe('eq.u-hugo');
      expect(server.sentTo('GET', '/rest/v1/enrollment')[0].params.get('user_id')).toBe(
        'eq.u-hugo',
      );
      const [attempts] = server.sentTo('GET', '/rest/v1/attempt');
      expect(attempts.params.get('user_id')).toBe('eq.u-hugo');
      expect(attempts.params.get('assignment_id')).toBe('not.is.null');
      // Without the code of the attempts
      expect(attempts.params.get('select')).not.toContain('current_code');
      // Only the thumb of each answer of the tutor, not what it said (7.4i4)
      expect(attempts.params.get('select')).toContain('tutor_interaction(attempt_id,helpful)');
      expect(attempts.params.get('select')).not.toContain('transcript');
    });

    it.each([
      ['a student the RLS hides', null],
      ['a user who is not a student', { id: 'u-marta', name: 'Marta', role: 'teacher' }],
    ])('does not find %s', async (_, user) => {
      answerRecord(user, []);

      await expect(service.studentRecord('u-x')).rejects.toMatchObject({ kind: 'not_found' });
    });
  });
});
