import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { AuthStore } from '../../auth/auth-store';
import { GuideStore } from '../../core/guide/guide-store';
import { LanguageService } from '../../core/i18n/language-service';
import { type AppTool, runTool } from '../../core/tools/app-tool';
import type { AttemptHistory } from '../../data/attempt';
import { AttemptService } from '../../data/attempt-service';
import type { AssignedExercise, ExerciseDetail } from '../../data/exercise';
import { ExerciseService } from '../../data/exercise-service';
import { GroupService } from '../../data/group-service';
import type { ProcessEvent } from '../../data/process-event';
import { StatsService } from '../../data/stats-service';
import type { TutorInteraction } from '../../data/tutor';
import { TutorService } from '../../data/tutor-service';
import type { AppUser } from '../../data/user';
import { recordGroup, studentRecord } from '../../teacher/student-record/student-record-testing';
import { exerciseAt, selfTools } from './self-tools';

function entry(id: string, title: string): AssignedExercise {
  return {
    exercise: {
      id,
      title,
      statement: '',
      topics: [],
      sourceLocale: 'es',
      translations: {},
      difficulty: 'initial',
    } as unknown as AssignedExercise['exercise'],
    assignmentId: `a-${id}`,
    group: {
      id: 'g',
      name: '1.º DAM B',
      label: null,
      subject: { id: 's', name: 'Programación básica', sourceLocale: 'es', translations: {} },
      schoolYear: '2026/27',
    },
    block: {
      id: 'b',
      groupId: 'g',
      position: 1,
      title: 'Tema 1',
      sourceLocale: 'es',
      translations: {},
      isHidden: false,
      opensAt: null,
    },
    dueAt: null,
    updatedAt: null,
    status: 'tests_failed',
    hintCount: 0,
    hintLevel: null,
    practice: null,
    repetitions: 0,
  };
}

const run = (passed: number, failed: number): ProcessEvent => ({
  id: `run-${passed}-${failed}`,
  attemptId: 't1',
  type: 'run',
  timestamp: '2026-11-12T10:00:00Z',
  detail: { passed, failed, failedTestIds: [] },
});

const hint = (level: 1 | 2): TutorInteraction => ({
  id: `h${level}`,
  attemptId: 't1',
  trigger: 'hint',
  hintLevel: level,
  studentMessage: null,
  transcript: 'Pista',
  emotion: 'encouragement',
  intensity: 1,
  elusion: false,
  promptVersion: 'v4',
  createdAt: '2026-11-12T10:00:00Z',
});

const USER = { id: 'u1', name: 'Lucía', email: 'lucia@tutoria.test' } as AppUser;

describe('exerciseAt', () => {
  it('reads the assignment of the exercise open at a URL', () => {
    expect(exerciseAt('/alumno/ejercicio/a-1?intento=2')).toBe('a-1');
    expect(exerciseAt('/alumno/ejercicio/')).toBeUndefined();
    expect(exerciseAt('/alumno')).toBeUndefined();
  });
});

describe('selfTools', () => {
  let user: ReturnType<typeof signal<AppUser | undefined>>;
  let url: string;
  let list: ReturnType<typeof vi.fn>;
  let history: ReturnType<typeof vi.fn>;
  let tools: AppTool[];

  const use = (name: string, args: unknown = {}) =>
    runTool(
      tools.find((tool) => tool.name === name)!,
      args,
    );

  beforeEach(() => {
    user = signal<AppUser | undefined>(USER);
    url = '/alumno/ejercicio/a-1';
    list = vi.fn(() =>
      Promise.resolve([
        { id: 't0', number: 1, status: 'submitted' },
        { id: 't1', number: 2, status: 'tests_failed' },
      ]),
    );
    history = vi.fn((): Promise<Partial<AttemptHistory>> =>
      Promise.resolve({
        events: [run(1, 3), run(2, 2), { ...run(0, 0), type: 'paste' } as ProcessEvent, run(4, 0)],
        interactions: [hint(1), { ...hint(2), trigger: 'question' }, hint(2)],
      }),
    );
    const detail = {
      ...entry('1', 'Suma'),
      exercise: { ...entry('1', 'Suma').exercise, functionName: 'sum', parameters: ['numbers'] },
      visibleTests: [],
      hiddenTestCount: 2,
    } as unknown as ExerciseDetail;
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthStore, useValue: { user } },
        { provide: LanguageService, useValue: { locale: 'es' } },
        {
          provide: Router,
          useValue: {
            get url() {
              return url;
            },
          },
        },
        {
          provide: ExerciseService,
          useValue: {
            listAssigned: () => Promise.resolve([entry('1', 'Suma'), entry('2', 'Media')]),
            getDetail: vi.fn(() => Promise.resolve(detail)),
          },
        },
        { provide: AttemptService, useValue: { list, history } },
        {
          provide: StatsService,
          useValue: { studentRecord: () => Promise.resolve(studentRecord()) },
        },
        {
          provide: GroupService,
          useValue: {
            myTeachers: () => Promise.resolve([{ groupId: 'g1', teacherName: 'Marta' }]),
          },
        },
        { provide: TutorService, useValue: { requestTimes: () => Promise.resolve([]) } },
        {
          provide: GuideStore,
          useValue: {
            tasks: signal([]),
            firstStepTasks: signal([]),
            state: signal({}),
            facts: signal({ known: new Set(), places: {} }),
          },
        },
      ],
    });
    tools = TestBed.runInInjectionContext(() => selfTools());
  });

  it('are the queries of what the student can know of themselves, all open to WebMCP', () => {
    expect(tools.map((tool) => [tool.name, tool.webMcp])).toEqual([
      ['getExerciseStats', true],
      ['getDeadlines', true],
      ['getMyDifficulties', true],
      ['getMyActivity', true],
      ['getTutorQuota', true],
      ['getMyAccount', true],
      ['getBlocks', true],
      ['getExerciseInfo', true],
      ['getGuideSteps', true],
      ['getTeacherView', true],
    ]);
  });

  it('tell how the student is doing with the exercise open now', async () => {
    expect(await use('getExerciseStats')).toEqual({
      ok: true,
      result: {
        exercise: 'Suma',
        status: 'tests_failed',
        attempts: [
          { number: 1, status: 'submitted' },
          { number: 2, status: 'tests_failed' },
        ],
        runs: 3,
        failedRuns: 2,
        lastRun: { passed: 4, failed: 0 },
        hints: 2,
        hintLevel: 2,
      },
    });
    expect(list).toHaveBeenCalledWith('a-1');
    expect(history).toHaveBeenCalledWith('t1');
  });

  it('tell it of another exercise, also outside one and before any attempt', async () => {
    url = '/alumno';
    list.mockResolvedValueOnce([]);
    expect(await use('getExerciseStats', { exercise: 'media' })).toEqual({
      ok: true,
      result: expect.objectContaining({ exercise: 'Media', attempts: [], runs: 0, lastRun: null }),
    });
    expect(list).toHaveBeenCalledWith('a-2');
    expect(await use('getExerciseStats')).toEqual({
      ok: false,
      error: 'Say which exercise: none is open now',
    });
  });

  it('say what they cannot find, and need a student', async () => {
    expect(await use('getExerciseInfo', { exercise: 'química' })).toEqual({
      ok: false,
      error: 'No assigned exercise matches «química»',
    });
    user.set(undefined);
    expect(await use('getBlocks')).toEqual({ ok: false, error: 'The student is not signed in' });
  });

  it('answer each query with the data of the student', async () => {
    const results = await Promise.all(
      [
        ['getDeadlines', {}],
        ['getMyDifficulties', {}],
        ['getMyActivity', { days: 7 }],
        ['getTutorQuota', {}],
        ['getMyAccount', {}],
        ['getBlocks', { subject: 'básica' }],
        ['getExerciseInfo', { exercise: 'suma' }],
        ['getGuideSteps', {}],
        ['getTeacherView', {}],
      ].map(([name, args]) => use(name as string, args)),
    );
    expect(results.every((each) => each.ok)).toBe(true);
    const [deadlines, , activity, quota, account, blocks, info, guide] = results.map((each) =>
      each.ok ? (each.result as Record<string, unknown>) : {},
    );
    expect(deadlines).toEqual({ today: expect.any(String), deadlines: [] });
    expect(activity['weeks']).toHaveLength(1);
    expect(quota).toMatchObject({ leftThisMinute: 6, leftToday: 60 });
    expect(account).toMatchObject({ name: 'Lucía', groups: [{ teacher: 'Marta' }] });
    expect(blocks).toMatchObject({ subjects: [{ subject: 'Programación básica' }] });
    expect(info).toMatchObject({ title: 'Suma', function: 'sum(numbers)', hiddenTests: 2 });
    expect(guide).toEqual({ tasks: [] });
    expect(recordGroup().id).toBe('g1');
  });
});
