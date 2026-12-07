import { inject } from '@angular/core';
import { Router } from '@angular/router';

import { AuthStore } from '../../auth/auth-store';
import { APP_PATHS } from '../../core/app-paths';
import { GuideStore } from '../../core/guide/guide-store';
import { LanguageService } from '../../core/i18n/language-service';
import { type AppTool, appTool, ToolError } from '../../core/tools/app-tool';
import { AttemptService } from '../../data/attempt-service';
import { ExerciseService } from '../../data/exercise-service';
import { GroupService } from '../../data/group-service';
import { exerciseText } from '../../data/localized-text';
import { StatsService } from '../../data/stats-service';
import { TutorService } from '../../data/tutor-service';
import { tutorQuota } from '../../data/tutor-quota';
import { TUTOR_TOOL } from '../../data/tutor/tutor-tools';
import { findAssigned } from './assigned-queries';
import {
  accountOf,
  activityOf,
  blocksOf,
  deadlinesOf,
  difficultiesOf,
  exerciseInfoOf,
  exerciseStats,
  guideStepsOf,
  teacherViewOf,
} from './self-queries';

/** The id of the assignment of the exercise open at a URL of the app, if one is (7.4k4). */
export function exerciseAt(url: string): string | undefined {
  const prefix = APP_PATHS.student.exercise('');
  const path = url.split(/[?#]/)[0];
  return path.startsWith(prefix) && path.length > prefix.length
    ? decodeURIComponent(path.slice(prefix.length))
    : undefined;
}

/**
 * The queries of what the student can know of themselves (7.4k4, D-144), for the tutor of the
 * exercise, the mascot and WebMCP: provided by the route of the area with its other tools, so they
 * work in and out of an exercise. Each reads what the app already shows the student, with their own
 * session and its row level security: nothing of anybody else.
 */
export function selfTools(): AppTool[] {
  const exercises = inject(ExerciseService);
  const attempts = inject(AttemptService);
  const stats = inject(StatsService);
  const groups = inject(GroupService);
  const tutor = inject(TutorService);
  const guide = inject(GuideStore);
  const auth = inject(AuthStore);
  const router = inject(Router);
  const locale = inject(LanguageService).locale;

  const student = () => {
    const user = auth.user();
    if (!user) throw new ToolError('The student is not signed in');
    return user;
  };
  const assigned = () => exercises.listAssigned(student().id);
  const record = () => stats.studentRecord(student().id);
  const find = async (exercise: string) => {
    const entry = findAssigned(await assigned(), exercise, locale);
    if (!entry) throw new ToolError(`No assigned exercise matches «${exercise}»`);
    return entry;
  };

  return [
    appTool(TUTOR_TOOL.getExerciseStats, async ({ exercise }) => {
      const open = exerciseAt(router.url);
      if (!exercise && !open) throw new ToolError('Say which exercise: none is open now');
      const entry = exercise ? await find(exercise) : await find(open as string);
      const list = await attempts.list(entry.assignmentId);
      const latest = list.at(-1);
      const history = latest ? await attempts.history(latest.id) : null;
      return exerciseStats(exerciseText(entry.exercise, locale).title, entry.status, list, history);
    }),
    appTool(TUTOR_TOOL.getDeadlines, async ({ subject, days }) =>
      deadlinesOf(await assigned(), Date.now(), locale, { subject, days }),
    ),
    appTool(TUTOR_TOOL.getMyDifficulties, async ({ subject }) =>
      difficultiesOf(await record(), locale, subject),
    ),
    appTool(TUTOR_TOOL.getMyActivity, async ({ days }) =>
      activityOf(await record(), Date.now(), days),
    ),
    appTool(TUTOR_TOOL.getTutorQuota, async () =>
      tutorQuota(await tutor.requestTimes(), Date.now()),
    ),
    appTool(TUTOR_TOOL.getMyAccount, async () => {
      const [own, teachers] = await Promise.all([record(), groups.myTeachers()]);
      return accountOf(student(), own, teachers, locale);
    }),
    appTool(TUTOR_TOOL.getBlocks, async ({ subject }) =>
      blocksOf(await assigned(), locale, subject),
    ),
    appTool(TUTOR_TOOL.getExerciseInfo, async ({ exercise }) =>
      exerciseInfoOf(await exercises.getDetail((await find(exercise)).assignmentId), locale),
    ),
    appTool(TUTOR_TOOL.getGuideSteps, ({ task }) =>
      guideStepsOf(guide.tasks(), guide.firstStepTasks(), guide.state(), guide.facts(), task),
    ),
    appTool(TUTOR_TOOL.getTeacherView, async ({ subject }) =>
      teacherViewOf(await record(), locale, subject),
    ),
  ];
}
