import type { Attempt, AttemptHistory, AttemptStatus } from '../../data/attempt';
import type { RunDetail } from '../../data/process-event';
import { reachedHintLevel } from '../../data/tutor';
import type { AppUser } from '../../data/user';
import type { AssignedExercise, ExerciseDetail } from '../../data/exercise';
import type { GroupTeacher } from '../../data/group-service';
import { groupName } from '../../data/group-name';
import {
  blockTitle,
  type ContentLocale,
  exerciseText,
  subjectName,
} from '../../data/localized-text';
import type {
  StudentExerciseRecord,
  StudentGroupRecord,
  StudentRecord,
} from '../../data/stats-service';
import { isTaskDone } from '../../core/guide/guide-progress';
import type { GuideFacts, GuideTask } from '../../core/guide/guide-task';
import type { GuideState } from '../../data/guide-state';
import { formatCall, formatValue } from '../../shared/format-value';
import { searchable } from '../../shared/searchable';
import { namesSubject, ofSubject } from './assigned-queries';

/*
 * What the tutor's queries of the student about themselves answer (7.4k4, D-144): pure functions of
 * what the app already reads for them (the catalog, their own record, the detail of an exercise),
 * with the facts and no figures for the model to work out. Nothing of anybody else.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;

/** How far ahead `getDeadlines` looks when it does not say. */
export const DEFAULT_DEADLINE_DAYS = 30;

/** How far back `getMyActivity` looks when it does not say: four weeks. */
export const DEFAULT_ACTIVITY_DAYS = 28;

const WEEK_DAYS = 7;

/**
 * What `getExerciseStats` answers of an exercise: its attempts and, from the history of the latest,
 * its runs and the hints asked for. Also the try of a teacher (4.3e), whose attempts are in memory.
 */
export function exerciseStats(
  exercise: string,
  status: AttemptStatus,
  attempts: readonly Attempt[],
  history: AttemptHistory | null,
): object {
  const runs = (history?.events ?? [])
    .filter((event) => event.type === 'run')
    .map((event) => event.detail as RunDetail);
  const interactions = history?.interactions ?? [];
  const lastRun = runs.at(-1);
  return {
    exercise,
    status,
    attempts: attempts.map(({ number, status }) => ({ number, status })),
    runs: runs.length,
    failedRuns: runs.filter((run) => run.failed > 0).length,
    lastRun: lastRun ? { passed: lastRun.passed, failed: lastRun.failed } : null,
    hints: interactions.filter((interaction) => interaction.trigger === 'hint').length,
    hintLevel: reachedHintLevel(interactions),
  };
}

/**
 * The due dates not submitted yet: overdue, and those of the next days, the soonest first. Today and
 * each date go written in the language and the time zone of the student (the browser's, unless
 * given): the model knows neither, and turned an ISO date in UTC into no date at all (7.4k4a).
 */
export function deadlinesOf(
  entries: readonly AssignedExercise[],
  now: number,
  locale: ContentLocale,
  {
    subject,
    days = DEFAULT_DEADLINE_DAYS,
    timeZone,
  }: { readonly subject?: string; readonly days?: number; readonly timeZone?: string },
) {
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone });
  const dueTime = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });
  const deadlines = (subject ? ofSubject(entries, subject, locale) : entries)
    .filter((entry) => entry.dueAt !== null && entry.status !== 'submitted')
    .map((entry) => ({ entry, due: Date.parse(entry.dueAt as string) }))
    .filter(({ due }) => due <= now + days * DAY_MS)
    .sort((a, b) => a.due - b.due)
    .map(({ entry, due }) => ({
      id: entry.assignmentId,
      title: exerciseText(entry.exercise, locale).title,
      subject: subjectName(entry.group.subject, locale).name,
      status: entry.status,
      due: dueTime.format(due),
      daysLeft: Math.floor((due - now) / DAY_MS),
    }));
  return { today: day.format(now), deadlines };
}

/** What a group of exercises (a topic or a block) says about how hard it is for the student. */
interface Struggle {
  exercises: number;
  passed: number;
  failing: number;
  inProgress: number;
  runs: number;
  hints: number;
  hintLevel: number;
  stuck: number;
}

/** Where the student struggles, by topic and by block, the hardest first. */
export function difficultiesOf(record: StudentRecord, locale: ContentLocale, subject?: string) {
  const byTopic = new Map<string, Struggle>();
  const byBlock = new Map<string, Struggle>();
  for (const group of groupsOf(record, locale, subject)) {
    const subjectShown = subjectName(group.subject, locale).name;
    for (const block of group.blocks) {
      const blockKey = `${blockTitle(block.block, locale).title} · ${subjectShown}`;
      for (const exercise of block.exercises) {
        add(byBlock, blockKey, exercise);
        for (const topic of exerciseText(exercise.exercise, locale).topics) {
          add(byTopic, topic, exercise);
        }
      }
    }
  }
  return {
    byTopic: hardestFirst(byTopic).map(([topic, struggle]) => ({ topic, ...struggle })),
    byBlock: hardestFirst(byBlock).map(([block, struggle]) => ({ block, ...struggle })),
  };
}

function add(groups: Map<string, Struggle>, key: string, { attempt }: StudentExerciseRecord): void {
  const struggle = groups.get(key) ?? {
    exercises: 0,
    passed: 0,
    failing: 0,
    inProgress: 0,
    runs: 0,
    hints: 0,
    hintLevel: 0,
    stuck: 0,
  };
  struggle.exercises++;
  if (attempt) {
    if (attempt.status === 'passed' || attempt.status === 'submitted') struggle.passed++;
    if (attempt.status === 'tests_failed') struggle.failing++;
    if (attempt.status === 'in_progress') struggle.inProgress++;
    struggle.runs += attempt.runs;
    struggle.hints += attempt.hints;
    struggle.hintLevel = Math.max(struggle.hintLevel, attempt.hintLevel ?? 0);
    if (attempt.stuck) struggle.stuck++;
  }
  groups.set(key, struggle);
}

/** Getting stuck first, then failing, then needing hints, then running often. */
function hardestFirst(groups: ReadonlyMap<string, Struggle>): [string, Struggle][] {
  const weight = (each: Struggle) => [each.stuck, each.failing, each.hints, each.runs];
  return [...groups].sort(([, a], [, b]) => {
    const [x, y] = [weight(a), weight(b)];
    const index = x.findIndex((value, at) => value !== y[at]);
    return index === -1 ? 0 : y[index] - x[index];
  });
}

/** When the student worked, week by week (the last one ends now), and the days since. */
export function activityOf(record: StudentRecord, now: number, days = DEFAULT_ACTIVITY_DAYS) {
  const attempts = record.groups
    .flatMap((group) => group.blocks.flatMap((block) => block.exercises))
    .flatMap(({ attempt }) => (attempt ? [attempt] : []));
  const count = Math.ceil(days / WEEK_DAYS);
  const weeks = Array.from({ length: count }, (_, index) => {
    const to = now - (count - 1 - index) * WEEK_DAYS * DAY_MS;
    const from = to - WEEK_DAYS * DAY_MS;
    const within = (at: string | null) =>
      at !== null && Date.parse(at) > from && Date.parse(at) <= to;
    return {
      from: new Date(from).toISOString().slice(0, 10),
      to: new Date(to).toISOString().slice(0, 10),
      started: attempts.filter((attempt) => within(attempt.startedAt)).length,
      workedOn: attempts.filter((attempt) => within(attempt.updatedAt)).length,
      submitted: attempts.filter((attempt) => within(attempt.finishedAt)).length,
    };
  });
  const last = Math.max(0, ...attempts.map((attempt) => Date.parse(attempt.updatedAt)));
  return { weeks, daysSinceLastWork: last ? Math.floor((now - last) / DAY_MS) : null };
}

/** What the teachers see of each exercise the student worked on, as the page of the student. */
export function teacherViewOf(record: StudentRecord, locale: ContentLocale, subject?: string) {
  return {
    groups: groupsOf(record, locale, subject).map((group) => ({
      subject: subjectName(group.subject, locale).name,
      group: groupName(group.name, group.label),
      exercises: group.blocks.flatMap((block) =>
        block.exercises.flatMap(({ exercise, attempt }) =>
          attempt
            ? [
                {
                  title: exerciseText(exercise, locale).title,
                  block: blockTitle(block.block, locale).title,
                  status: attempt.status,
                  runs: attempt.runs,
                  hints: attempt.hints,
                  hintLevel: attempt.hintLevel,
                  // What they said of the answers of the tutor («¿Te ha ayudado?», 7.4i4)
                  unhelpfulAnswers: attempt.unhelpful,
                  stuck: attempt.stuck,
                  helpRequests: attempt.helpRequests,
                  pastedChars: attempt.pastedChars,
                  timesLeftTheWindow: attempt.absences,
                  minutesAway: Math.round(attempt.awayMs / MINUTE_MS),
                },
              ]
            : [],
        ),
      ),
    })),
  };
}

/** The student's account and groups, with the name of each teacher. */
export function accountOf(
  user: AppUser,
  record: StudentRecord,
  teachers: readonly GroupTeacher[],
  locale: ContentLocale,
) {
  return {
    name: user.name,
    email: user.email,
    groups: record.groups.map((group) => ({
      class: groupName(group.name, group.label),
      subject: subjectName(group.subject, locale).name,
      schoolYear: group.schoolYear,
      teacher: teachers.find((teacher) => teacher.groupId === group.id)?.teacherName ?? null,
    })),
  };
}

/** The blocks of each subject, in order, with how many are passed and the nearest due date. */
export function blocksOf(
  entries: readonly AssignedExercise[],
  locale: ContentLocale,
  subject?: string,
) {
  const shown = subject ? ofSubject(entries, subject, locale) : entries;
  const subjects = [...new Set(shown.map((entry) => entry.group.id))].map((groupId) => {
    const ofGroup = shown.filter((entry) => entry.group.id === groupId);
    const blocks = [...new Set(ofGroup.map((entry) => entry.block.id))]
      .map((blockId) => ofGroup.filter((entry) => entry.block.id === blockId))
      .sort((a, b) => a[0].block.position - b[0].block.position)
      .map((ofBlock) => ({
        title: blockTitle(ofBlock[0].block, locale).title,
        exercises: ofBlock.length,
        passed: ofBlock.filter((entry) => entry.status === 'passed' || entry.status === 'submitted')
          .length,
        nextDueAt:
          ofBlock
            .filter((entry) => entry.dueAt !== null && entry.status !== 'submitted')
            .map((entry) => entry.dueAt as string)
            .sort()[0] ?? null,
      }));
    return {
      subject: subjectName(ofGroup[0].group.subject, locale).name,
      group: groupName(ofGroup[0].group.name, ofGroup[0].group.label),
      blocks,
    };
  });
  return { subjects };
}

/** What an exercise asks, with the examples of its statement: never the hidden tests. */
export function exerciseInfoOf(detail: ExerciseDetail, locale: ContentLocale) {
  const text = exerciseText(detail.exercise, locale);
  return {
    id: detail.assignmentId,
    title: text.title,
    statement: text.statement,
    topics: text.topics,
    difficulty: detail.exercise.difficulty,
    block: blockTitle(detail.block, locale).title,
    subject: subjectName(detail.group.subject, locale).name,
    dueAt: detail.dueAt,
    function: `${detail.exercise.functionName}(${detail.exercise.parameters.join(', ')})`,
    examples: detail.visibleTests
      .filter((test) => !test.isHidden)
      .map((test) => ({
        call: formatCall(detail.exercise.functionName, test.input),
        returns: formatValue(test.expectedOutput),
      })),
    hiddenTests: detail.hiddenTestCount,
  };
}

/** The tasks of the guided help, whether each is done, and the steps of those asked for. */
export function guideStepsOf(
  tasks: readonly GuideTask[],
  firstSteps: readonly GuideTask[],
  state: GuideState,
  facts: GuideFacts,
  task?: string,
) {
  const wanted = task === undefined ? undefined : searchable(task);
  return {
    tasks: tasks.map((each) => ({
      title: each.title,
      summary: each.summary,
      firstStep: firstSteps.includes(each),
      done: isTaskDone(each, state, facts),
      ...(wanted !== undefined && searchable(each.title).includes(wanted)
        ? {
            steps: each.steps.map(({ title, text, action }) => ({
              title,
              text,
              ...(action ? { action } : {}),
            })),
          }
        : {}),
    })),
  };
}

function groupsOf(
  record: StudentRecord,
  locale: ContentLocale,
  subject: string | undefined,
): readonly StudentGroupRecord[] {
  return subject
    ? record.groups.filter((group) => namesSubject(group.subject, subject, locale))
    : record.groups;
}
