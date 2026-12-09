import type { AttemptStatus } from '../../data/attempt';
import { type AssignedExercise, DIFFICULTIES, type Difficulty } from '../../data/exercise';
import {
  blockTitle,
  type ContentLocale,
  exerciseText,
  subjectName,
} from '../../data/localized-text';
import { groupName } from '../../data/group-name';
import type { ProgressCounts, TOOL_STATUSES } from '../../data/tutor/tutor-tools';
import { countByStatus, nextExercise } from '../catalog/catalog-blocks';

export interface SubjectProgress extends ProgressCounts {
  readonly subject: string;
  readonly group: string;
}

/** What `getMyProgress` gives (2.5e): the counts of each subject the student studies, and in all. */
export interface ProgressSummary {
  readonly subjects: readonly SubjectProgress[];
  readonly total: ProgressCounts;
}

/** An assigned exercise as a tool gives it: the id is the one of its assignment. */
export interface FoundExercise {
  readonly id: string;
  readonly title: string;
  readonly block: string;
  readonly subject: string;
  readonly status: AttemptStatus;
  readonly difficulty: Difficulty;
}

export interface ExerciseFilters {
  readonly text?: string;
  readonly status?: (typeof TOOL_STATUSES)[number];
  readonly difficulty?: Difficulty;
  readonly limit?: number;
}

/** The exercises a search gives when it does not say how many. */
export const DEFAULT_SEARCH_LIMIT = 5;

/** A single letter says nothing about an exercise; two can («if»). */
const MIN_WORD_LENGTH = 2;

/**
 * Words that say nothing about an exercise, in the three languages: a search looks for the others,
 * however short they are (7.4i5).
 */
const STOP_WORDS: ReadonlySet<string> = new Set([
  ...['de', 'del', 'la', 'las', 'el', 'los', 'un', 'una', 'uno', 'unos', 'unas', 'en', 'con'],
  ...['por', 'que', 'para', 'sobre', 'of', 'the', 'an', 'and', 'to', 'one', 'about', 'some'],
  ...['els', 'les', 'amb', 'per', 'uns', 'unes'],
]);

/** The progress of each group of the student, one per subject, optionally only some subjects. */
export function progressSummary(
  entries: readonly AssignedExercise[],
  locale: ContentLocale,
  subject?: string,
): ProgressSummary {
  const groups = [...new Set(entries.map((entry) => entry.group.id))].map((groupId) =>
    entries.filter((entry) => entry.group.id === groupId),
  );
  const subjects = groups
    .map((ofGroup) => ({
      subject: subjectName(ofGroup[0].group.subject, locale).name,
      group: groupName(ofGroup[0].group.name, ofGroup[0].group.label),
      ...counts(ofGroup),
    }))
    .filter((each) => !subject || normalized(each.subject).includes(normalized(subject)));
  const shown = entries.filter((entry) =>
    subjects.some((each) => each.subject === subjectName(entry.group.subject, locale).name),
  );
  return { subjects, total: counts(shown) };
}

function counts(entries: readonly AssignedExercise[]): ProgressCounts {
  const byStatus = countByStatus(entries);
  return {
    assigned: entries.length,
    passed: byStatus.passed + byStatus.submitted,
    submitted: byStatus.submitted,
    readyToSubmit: byStatus.passed,
    toPass: byStatus.in_progress + byStatus.tests_failed + byStatus.not_started,
    inProgress: byStatus.in_progress,
    failing: byStatus.tests_failed,
    notStarted: byStatus.not_started,
  };
}

/**
 * The exercises of the subjects whose name has the words, in the language of the interface or in
 * the original one, without accents: «uno medio de entorno cliente» opens one of that subject.
 */
export function ofSubject(
  entries: readonly AssignedExercise[],
  subject: string,
  locale: ContentLocale,
): AssignedExercise[] {
  return entries.filter((entry) => namesSubject(entry.group.subject, subject, locale));
}

/** Whether the name of a subject has the words, in either language and without accents. */
export function namesSubject(
  subject: AssignedExercise['group']['subject'],
  words: string,
  locale: ContentLocale,
): boolean {
  const wanted = normalized(words);
  return [subjectName(subject, locale).name, subject.name].some((name) =>
    normalized(name).includes(wanted),
  );
}

/**
 * The assigned exercises that match, best matches first and otherwise in the order of the catalog:
 * words of the title, a topic, the block or the subject (without accents, singular or plural), a
 * status and a difficulty.
 */
export function searchAssigned(
  entries: readonly AssignedExercise[],
  { text, status, difficulty, limit = DEFAULT_SEARCH_LIMIT }: ExerciseFilters,
  locale: ContentLocale,
): FoundExercise[] {
  return scored(entries, text, locale)
    .filter(({ entry }) => matchesStatus(entry.status, status))
    .filter(({ entry }) => !difficulty || entry.exercise.difficulty === difficulty)
    .slice(0, limit)
    .map(({ entry }) => found(entry, locale));
}

/**
 * The exercise a tool should open: `next` is the one the catalog suggests; otherwise, the id of the
 * assignment or of the exercise, or the best match of the words, the pending ones first.
 */
export function findAssigned(
  entries: readonly AssignedExercise[],
  query: string,
  locale: ContentLocale,
): AssignedExercise | null {
  if (query === 'next') return nextExercise(entries)?.entry ?? null;
  // «The hardest one» (7.4k2): the first of the difficulty still to pass, else any of it
  if (isDifficulty(query)) {
    const ofIt = entries.filter((entry) => entry.exercise.difficulty === query);
    return ofIt.find((entry) => !PASSED.includes(entry.status)) ?? ofIt[0] ?? null;
  }
  const byId = entries.find((entry) => entry.assignmentId === query || entry.exercise.id === query);
  if (byId) return byId;
  const [best] = scored(entries, query, locale).sort(
    (a, b) => b.score - a.score || pendingFirst(a.entry) - pendingFirst(b.entry),
  );
  return best?.entry ?? null;
}

/** What the tutor asks to open (7.4k4): an exercise named, or a topic and a difficulty, or both. */
export interface ExerciseChoice {
  readonly exercise?: string;
  readonly text?: string;
  readonly difficulty?: Difficulty;
}

/**
 * The exercise `openExercise` opens of those given (already of the subject asked for, if any): the
 * one named, of the difficulty given; else the first match of the topic and the difficulty still to
 * pass, or any of them; else the one the catalog suggests.
 */
export function pickAssigned(
  entries: readonly AssignedExercise[],
  { exercise, text, difficulty }: ExerciseChoice,
  locale: ContentLocale,
): AssignedExercise | null {
  const ofDifficulty = difficulty
    ? entries.filter((entry) => entry.exercise.difficulty === difficulty)
    : entries;
  if (exercise) return findAssigned(ofDifficulty, exercise, locale);
  if (text === undefined && !difficulty) return nextExercise(entries)?.entry ?? null;
  const matches = scored(ofDifficulty, text, locale).map(({ entry }) => entry);
  return matches.find((entry) => !PASSED.includes(entry.status)) ?? matches[0] ?? null;
}

/** The statuses of an exercise already passed, submitted or not. */
const PASSED: readonly AttemptStatus[] = ['passed', 'submitted'];

function isDifficulty(text: string): text is Difficulty {
  return (DIFFICULTIES as readonly string[]).includes(text);
}

function pendingFirst(entry: AssignedExercise): number {
  return entry.status === 'submitted' ? 1 : 0;
}

/** Each entry with how many words of the text it has; without a text, every entry. */
function scored(
  entries: readonly AssignedExercise[],
  text: string | undefined,
  locale: ContentLocale,
): { readonly entry: AssignedExercise; readonly score: number }[] {
  const all = entries.map((entry) => ({ entry, score: 0 }));
  if (text === undefined) return all;
  const words = wordsOf(text);
  return all
    .map(({ entry }) => {
      const haystack = searchableText(entry, locale);
      const score = words.filter((options) => options.some((word) => haystack.includes(word)));
      return { entry, score: score.length };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);
}

/** What a search looks in: the texts in the language of the interface and in the original one. */
function searchableText(entry: AssignedExercise, locale: ContentLocale): string {
  const shown = exerciseText(entry.exercise, locale);
  return normalized(
    [
      shown.title,
      ...shown.topics,
      entry.exercise.title,
      ...entry.exercise.topics,
      blockTitle(entry.block, locale).title,
      subjectName(entry.group.subject, locale).name,
    ].join(' '),
  );
}

/**
 * The words of code that name a topic of the catalog, as stems and in the three languages: «if» is
 * what a student says and «Condicionales» is what the exercise says (7.4i5). Each is a stem of the
 * words the texts use, so one of them is enough to find the exercise.
 */
const TERM_ALIASES: Readonly<Record<string, readonly string[]>> = {
  if: ['condicional', 'conditional'],
  else: ['condicional', 'conditional'],
  switch: ['condicional', 'conditional'],
  for: ['bucle', 'loop'],
  while: ['bucle', 'loop'],
  loop: ['bucle', 'loop'],
  array: ['vector', 'array'],
  string: ['caden', 'string'],
};

/**
 * The words that say something, each with the stems that may say it: «vectores» finds «vector» and
 * «bucle» finds «bucles», and «if» finds «condicionales» although it is shorter than any word.
 */
function wordsOf(text: string): (readonly string[])[] {
  return normalized(text)
    .split(/[^a-z0-9]+/)
    .map((word) => (word.length > 4 ? word.replace(/e?s$/, '') : word))
    .flatMap((stem): (readonly string[])[] => {
      if (Object.hasOwn(TERM_ALIASES, stem)) return [TERM_ALIASES[stem]];
      return stem.length >= MIN_WORD_LENGTH && !STOP_WORDS.has(stem) ? [[stem]] : [];
    });
}

function matchesStatus(
  status: AttemptStatus,
  wanted: (typeof TOOL_STATUSES)[number] | undefined,
): boolean {
  if (!wanted) return true;
  return wanted === 'pending' ? status !== 'submitted' : status === wanted;
}

function found(entry: AssignedExercise, locale: ContentLocale): FoundExercise {
  return {
    id: entry.assignmentId,
    title: exerciseText(entry.exercise, locale).title,
    block: blockTitle(entry.block, locale).title,
    subject: subjectName(entry.group.subject, locale).name,
    status: entry.status,
    difficulty: entry.exercise.difficulty,
  };
}

/** Lower case and without accents, to compare what people write. */
function normalized(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
