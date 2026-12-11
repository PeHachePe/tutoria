import { inject } from '@angular/core';
import { Router } from '@angular/router';

import { APP_PATHS, TEACHER_PARAMS } from '../../core/app-paths';
import { LanguageService } from '../../core/i18n/language-service';
import { type AppTool, appTool, ToolError } from '../../core/tools/app-tool';
import { type LiveGroup, LiveService, type LiveStudent } from '../../data/live-service';
import { blockTitle } from '../../data/localized-text';
import { schoolYearOf } from '../../data/school-year';
import { StatsService } from '../../data/stats-service';
import {
  blockProgressOf,
  groupLabel,
  groupSearchText,
  matchesWords,
  pickOne,
  stuckOf,
  studentSummaryOf,
  teacherGroupsOf,
} from './teacher-queries';
import { TEACHER_TOOL, type TeacherPage } from '../../data/tutor/teacher-tools';

/** The pages that show one group, chosen by `?grupo=`. */
const GROUP_PAGES: Partial<Record<TeacherPage, string>> = {
  live: APP_PATHS.teacher.live,
  history: APP_PATHS.teacher.history,
  blocks: APP_PATHS.teacher.blocks,
};

/**
 * The tools of the teacher's area (7.4l, D-173), provided by its route: what the live panel, the
 * history and the page of a student show, and going to a page. Only reads and navigation: what
 * changes something is declared by its page and asks the teacher first (assignExercise, in Bloques).
 */
export function teacherTools(): AppTool[] {
  const live = inject(LiveService);
  const stats = inject(StatsService);
  const router = inject(Router);
  const locale = inject(LanguageService).locale;

  const isCurrent = (group: LiveGroup) => group.schoolYear === schoolYearOf(new Date());

  const currentGroups = async () => (await live.listGroups()).filter(isCurrent);

  /** The group named: one of this year if any matches, as the screens open on them (5.2e). */
  const findGroup = async (query: string): Promise<LiveGroup> => {
    const groups = await live.listGroups();
    const current = groups.filter(isCurrent);
    const matches = (group: LiveGroup) =>
      group.id === query || matchesWords(groupSearchText(group, locale), query);
    return pickOne(current.some(matches) ? current : groups, query, {
      id: (group) => group.id,
      text: (group) => groupSearchText(group, locale),
      what: 'group',
    });
  };

  /** Without a group named, the only one of this year: with more, the agent must say which. */
  const onlyGroup = async (): Promise<LiveGroup> => {
    const groups = await currentGroups();
    if (groups.length === 1) return groups[0];
    const names = groups.map((group) => groupLabel(group, locale)).join(', ');
    throw new ToolError(
      groups.length ? `Say which group: ${names}` : 'The teacher has no group this school year',
    );
  };

  /** A student of the group named or of this year's groups, by id or words of their name. */
  const findStudent = async (query: string, group?: string): Promise<LiveStudent> => {
    const groups = group ? [await findGroup(group)] : await currentGroups();
    const snapshots = await Promise.all(groups.map((each) => live.snapshot(each.id, null)));
    const students = new Map(
      snapshots.flatMap(({ students }) => students.map((student) => [student.id, student])),
    );
    return pickOne([...students.values()], query, {
      id: (student) => student.id,
      text: (student) => student.name,
      what: 'student',
    });
  };

  return [
    appTool(TEACHER_TOOL.getTeacherGroups, async ({ includePast }) =>
      teacherGroupsOf(await live.listGroups(), locale, new Date(), includePast ?? false),
    ),
    appTool(TEACHER_TOOL.getStuckStudents, async ({ group }) => {
      const groups = group ? [await findGroup(group)] : await currentGroups();
      const now = Date.now();
      return Promise.all(
        groups.map(async (each) => stuckOf(each, await live.snapshot(each.id, null), now, locale)),
      );
    }),
    appTool(TEACHER_TOOL.getBlockProgress, async ({ group, block }) => {
      const chosen = group ? await findGroup(group) : await onlyGroup();
      const blockId = block
        ? pickOne(chosen.blocks, block, {
            id: (each) => each.id,
            text: (each) => blockTitle(each, locale).title,
            what: 'block',
          }).id
        : undefined;
      const history = await stats.groupHistory(chosen.id);
      return blockProgressOf(groupLabel(chosen, locale), history, locale, blockId);
    }),
    appTool(TEACHER_TOOL.getStudentSummary, async ({ student, group }) => {
      const found = await findStudent(student, group);
      return studentSummaryOf(await stats.studentRecord(found.id), locale);
    }),
    appTool(TEACHER_TOOL.openTeacherPage, async ({ to, group, student, attempt }) => {
      if (to === 'student') {
        if (!student) throw new ToolError('Say which student');
        const found = await findStudent(student, group);
        await router.navigateByUrl(
          attempt
            ? APP_PATHS.teacher.studentAttempt(found.id, attempt)
            : APP_PATHS.teacher.student(found.id),
        );
        return { opened: to, student: found.name };
      }
      if (to === 'live' && attempt) {
        await router.navigateByUrl(APP_PATHS.teacher.attempt(attempt));
        return { opened: to, attempt };
      }
      const path = GROUP_PAGES[to];
      if (!path) {
        await router.navigateByUrl(
          to === 'exercises' ? APP_PATHS.teacher.exercises : APP_PATHS.teacher.groups,
        );
        return { opened: to };
      }
      const chosen = group ? await findGroup(group) : undefined;
      await router.navigate([path], {
        queryParams: chosen ? { [TEACHER_PARAMS.group]: chosen.id } : {},
      });
      return chosen ? { opened: to, group: groupLabel(chosen, locale) } : { opened: to };
    }),
  ];
}
