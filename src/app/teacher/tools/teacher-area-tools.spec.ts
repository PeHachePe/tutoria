import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { LanguageService } from '../../core/i18n/language-service';
import { type AppTool, runTool } from '../../core/tools/app-tool';
import { LiveService } from '../../data/live-service';
import { StatsService } from '../../data/stats-service';
import { blockStats } from '../history/history-testing';
import { FakeLiveService, GROUPS, testSnapshot } from '../live/live-testing';
import { studentRecord } from '../student-record/student-record-testing';
import { teacherTools } from './teacher-area-tools';

/** The same class two years ago: a name that matches one of this year too. */
const PAST_GROUP = { ...GROUPS[0], id: 'g0', schoolYear: '2020/21' };

describe('teacherTools', () => {
  let live: FakeLiveService;
  let stats: { groupHistory: ReturnType<typeof vi.fn>; studentRecord: ReturnType<typeof vi.fn> };
  let router: { navigate: ReturnType<typeof vi.fn>; navigateByUrl: ReturnType<typeof vi.fn> };
  let tools: AppTool[];

  const use = (name: string, args: unknown = {}) =>
    runTool(
      tools.find((tool) => tool.name === name)!,
      args,
    );

  beforeEach(() => {
    live = new FakeLiveService();
    live.groups = () => Promise.resolve([...GROUPS, PAST_GROUP]);
    stats = {
      groupHistory: vi.fn(() =>
        Promise.resolve({ students: 3, progress: [], blocks: [blockStats('b1')], deadlines: [] }),
      ),
      studentRecord: vi.fn(() => Promise.resolve(studentRecord())),
    };
    router = {
      navigate: vi.fn(() => Promise.resolve(true)),
      navigateByUrl: vi.fn(() => Promise.resolve(true)),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: LiveService, useValue: live },
        { provide: StatsService, useValue: stats },
        { provide: Router, useValue: router },
        { provide: LanguageService, useValue: { locale: 'es' } },
      ],
    });
    tools = TestBed.runInInjectionContext(() => teacherTools());
  });

  it('are the reads of the area and going to a page, all open to WebMCP', () => {
    expect(tools.map((tool) => [tool.name, tool.webMcp, tool.annotations?.readOnlyHint])).toEqual([
      ['getTeacherGroups', true, true],
      ['getStuckStudents', true, true],
      ['getBlockProgress', true, true],
      ['getStudentSummary', true, true],
      ['openTeacherPage', true, false],
    ]);
  });

  it("list this year's groups, and the past ones when asked", async () => {
    const current = await use('getTeacherGroups');
    const every = await use('getTeacherGroups', { includePast: true });

    expect(current.ok && (current.result as unknown[]).length).toBe(2);
    expect(every.ok && (every.result as unknown[]).length).toBe(3);
  });

  it('read who needs the teacher in each group of this year, or in the one named', async () => {
    const all = await use('getStuckStudents');
    expect(all.ok && (all.result as { groupId: string }[]).map((group) => group.groupId)).toEqual([
      'g1',
      'g2',
    ]);
    expect(live.snapshotCalls).toEqual(['g1/todos', 'g2/todos']);

    // «DAW A» is also the class of 2020/21: this year's goes first
    const named = await use('getStuckStudents', { group: 'daw a' });
    expect(named.ok && (named.result as { groupId: string }[])[0].groupId).toBe('g1');
    const past = await use('getStuckStudents', { group: '2020/21' });
    expect(past.ok && (past.result as { groupId: string }[])[0].groupId).toBe('g0');
  });

  it('read how a group does, in every block or in the one named', async () => {
    expect(await use('getBlockProgress')).toEqual({
      ok: false,
      error: 'Say which group: 1.º DAW A · Programación básica, 1.º DAM B · Programación básica',
    });

    const result = await use('getBlockProgress', { group: 'DAW A', block: 'b1' });
    expect(stats.groupHistory).toHaveBeenCalledWith('g1');
    expect(result).toMatchObject({
      ok: true,
      result: { group: '1.º DAW A · Programación básica', students: 3, blocks: [{ id: 'b1' }] },
    });
    expect(await use('getBlockProgress', { group: 'DAW A', block: 'arrays' })).toEqual({
      ok: false,
      error: 'No block matches «arrays»',
    });
  });

  it('take the only group of the year, and say when there is none', async () => {
    live.groups = () => Promise.resolve([GROUPS[0], PAST_GROUP]);
    expect(await use('getBlockProgress')).toMatchObject({ ok: true });

    live.groups = () => Promise.resolve([PAST_GROUP]);
    expect(await use('getBlockProgress')).toEqual({
      ok: false,
      error: 'The teacher has no group this school year',
    });
  });

  it('read the summary of a student found by name among those of the groups', async () => {
    const result = await use('getStudentSummary', { student: 'bea' });

    expect(stats.studentRecord).toHaveBeenCalledWith('bea');
    expect(result).toMatchObject({ ok: true, result: { student: 'Hugo Sánchez' } });
    expect(await use('getStudentSummary', { student: 'Zoe', group: 'DAM B' })).toEqual({
      ok: false,
      error: 'No student matches «Zoe»',
    });
    expect(live.snapshotCalls.at(-1)).toBe('g2/todos');
  });

  it('open the page of a student, or one of their attempts', async () => {
    expect(await use('openTeacherPage', { to: 'student' })).toEqual({
      ok: false,
      error: 'Say which student',
    });
    expect(await use('openTeacherPage', { to: 'student', student: 'Cai' })).toEqual({
      ok: true,
      result: { opened: 'student', student: 'Cai' },
    });
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/docente/alumnos/cai');

    await use('openTeacherPage', { to: 'student', student: 'ana', attempt: 'a1' });
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/docente/alumnos/ana/a1');
  });

  it('open the detail of an attempt from the live panel, the bank and the groups', async () => {
    await use('openTeacherPage', { to: 'live', attempt: 'a1' });
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/docente/en-vivo/a1');
    await use('openTeacherPage', { to: 'exercises' });
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/docente/ejercicios');
    expect(await use('openTeacherPage', { to: 'groups' })).toEqual({
      ok: true,
      result: { opened: 'groups' },
    });
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/docente/grupos');
  });

  it('open a page of a group, the one named or the one it shows by itself', async () => {
    expect(await use('openTeacherPage', { to: 'history', group: 'DAM B' })).toEqual({
      ok: true,
      result: { opened: 'history', group: '1.º DAM B · Programación básica' },
    });
    expect(router.navigate).toHaveBeenLastCalledWith(['/docente/historico'], {
      queryParams: { grupo: 'g2' },
    });

    expect(await use('openTeacherPage', { to: 'blocks' })).toEqual({
      ok: true,
      result: { opened: 'blocks' },
    });
    expect(router.navigate).toHaveBeenLastCalledWith(['/docente/bloques'], { queryParams: {} });
  });

  it('say when no group of the year has that student', async () => {
    live.snapshots = () => Promise.resolve(testSnapshot({ students: [] }));
    expect(await use('getStudentSummary', { student: 'Ana' })).toEqual({
      ok: false,
      error: 'No student matches «Ana»',
    });
  });
});
