import type { AppLocale } from '../../core/i18n/locale';
import type {
  ClassSubject,
  ManagedClass,
  ManagedGroup,
  RosterStudent,
} from '../../data/group-service';
import { subjectName } from '../../data/localized-text';
import { toCsv } from '../../shared/download-text';

/** A class as the selector of the screen offers it (5.2d). */
export interface ClassOption {
  readonly managed: ManagedClass;
  readonly id: string;
  /** «1.º DAW A · 2026/27». */
  readonly label: string;
}

/** The classes as the service orders them (the most recent year first, then by name). */
export function labelClasses(classes: readonly ManagedClass[]): ClassOption[] {
  return classes.map((managed) => ({
    managed,
    id: managed.schoolClass.id,
    label: `${managed.schoolClass.name} · ${managed.schoolClass.schoolYear}`,
  }));
}

/** «Programación básica», or «Programación básica · Desdoble inglés» for a split. */
export function subjectLine(managed: ManagedGroup, locale: AppLocale): string {
  const subject = subjectName(managed.subject, locale).name;
  return managed.group.label ? `${subject} · ${managed.group.label}` : subject;
}

/** The groups of a class as its dialogs read them, whoever teaches them. */
export function classSubjectsOf(groups: readonly ManagedGroup[]): ClassSubject[] {
  return groups.map(({ group, teacherName }) => ({
    subjectId: group.subjectId,
    label: group.label,
    teacherName,
  }));
}

/** By subject in the language of the interface, the group of the whole class before its splits. */
export function sortClassGroups(
  groups: readonly ManagedGroup[],
  locale: AppLocale,
): ManagedGroup[] {
  const subject = (managed: ManagedGroup) => subjectName(managed.subject, locale).name;
  return [...groups].sort(
    (a, b) =>
      subject(a).localeCompare(subject(b), locale) ||
      (a.group.label ?? '').localeCompare(b.group.label ?? '', locale),
  );
}

/**
 * The label a new split of a subject starts with: «Desdoble 1» for its first split, whether or not
 * the class has its group of the whole class, then the next number nobody uses.
 */
export function nextSplitLabel(groups: readonly ClassSubject[], subjectId: string): string {
  const splits = groups.filter((group) => group.subjectId === subjectId && group.label !== null);
  const taken = new Set(splits.map(({ label }) => label));
  let number = splits.length + 1;
  while (taken.has(splitLabel(number))) number++;
  return splitLabel(number);
}

function splitLabel(number: number): string {
  return $localize`:@@classList.split:Desdoble ${number}:number:`;
}

/** Words left out of the initials of a subject, in the languages of the interface. */
const MINOR_WORDS = new Set([
  'a',
  'al',
  'amb',
  'and',
  'con',
  'de',
  'del',
  'e',
  'el',
  'els',
  'en',
  'i',
  'in',
  'la',
  'las',
  'les',
  'los',
  'of',
  'per',
  'para',
  'por',
  'the',
  'y',
]);

/** An article elided in Catalan, «d'aplicacions»: the word counts from what follows it. */
const ELISION = /^[dl]['’]/i;

/** The words of a name that give its initials, without the minor ones nor an elided article. */
function initialWords(name: string): string[] {
  return name
    .split(/\s+/)
    .map((word) => word.replace(ELISION, ''))
    .filter((word) => word !== '' && !MINOR_WORDS.has(word.toLowerCase()));
}

/** Letters taken of a name of one word: «PRO». */
const ONE_WORD_LETTERS = 3;

/**
 * The initials of a subject, for the head of its column: «Programación básica» is PB and
 * «Desarrollo web en entorno cliente», DWEC; a name of one word keeps its first three letters.
 */
export function subjectInitials(name: string): string {
  const words = initialWords(name);
  const initials =
    words.length === 1
      ? words[0].slice(0, ONE_WORD_LETTERS)
      : words.map((word) => word[0]).join('');
  return initials.toLocaleUpperCase();
}

/**
 * The initials of the subjects of one table, told apart (7.4n5): where two subjects would have the
 * same ones («Programación básica» and «Proyecto básico», PB), the first word that differs takes the
 * letters that tell it apart («ProgB», «ProyB»), and so on while two are still alike. Those that
 * differ only in a word the other lacks («Programación», «Programación rápida operativa») are
 * numbered from the second («PRO», «PRO2»). The same subject twice, as a split, keeps the same ones.
 */
export function distinctInitials(names: readonly string[]): string[] {
  const words = names.map((name) => initialWords(name));
  const folded = words.map((list) => list.map((word) => word.toLowerCase()));
  const usual = words.map((list) => list.map(() => (list.length === 1 ? ONE_WORD_LETTERS : 1)));
  const letters = usual.map((counts) => [...counts]);
  const shown = (index: number) =>
    letters[index].every((count, at) => count === usual[index][at])
      ? subjectInitials(names[index])
      : words[index].map((word, at) => capitalized(word.slice(0, letters[index][at]))).join('');
  const alike = () =>
    groupBy(
      names.map((_, index) => index),
      (index) => shown(index).toLocaleUpperCase(),
    ).filter((group) => new Set(group.map((index) => folded[index].join(' '))).size > 1);
  // Each round lengthens at least one word of each group alike, or no round would help
  for (let round = Math.max(...folded.map((list) => list.length)); round > 0; round--) {
    const groups = alike();
    if (groups.length === 0) break;
    for (const group of groups) lengthen(group, folded, letters);
  }
  const result = names.map((_, index) => shown(index));
  for (const group of alike()) {
    // Within the group, the same subject keeps the same number
    const subjects = [...new Set(group.map((index) => folded[index].join(' ')))];
    for (const index of group) {
      const number = subjects.indexOf(folded[index].join(' ')) + 1;
      if (number > 1) result[index] += number;
    }
  }
  return result;
}

/** At the first word not alike in the group, as many letters as tell each one from the others. */
function lengthen(group: readonly number[], words: string[][], letters: number[][]): void {
  const at = firstDifferent(group.map((index) => words[index]));
  for (const index of group) {
    const word = words[index][at];
    if (word === undefined) continue;
    const others = group.map((other) => words[other][at] ?? '').filter((other) => other !== word);
    let count = letters[index][at];
    while (count < word.length && others.some((other) => other.startsWith(word.slice(0, count)))) {
      count++;
    }
    letters[index][at] = count;
  }
}

/** The first position where the lists of words are not all the same. */
function firstDifferent(lists: readonly string[][]): number {
  let at = 0;
  while (lists.every((list) => list[at] === lists[0][at])) at++;
  return at;
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return [...groups.values()];
}

function capitalized(word: string): string {
  return word.charAt(0).toLocaleUpperCase() + word.slice(1);
}

/** A column of the table of the students: a group of the class. */
export interface RosterColumn {
  readonly managed: ManagedGroup;
  /** «PB». */
  readonly initials: string;
  /** Under the initials: the label of a split and the teacher, «Desdoble inglés · Javier». */
  readonly detail: string;
  /** What the column is, whole: «Programación básica · Desdoble inglés». */
  readonly title: string;
}

/** The columns of the groups, in the order given. */
export function rosterColumns(groups: readonly ManagedGroup[], locale: AppLocale): RosterColumn[] {
  const initials = distinctInitials(groups.map(({ subject }) => subjectName(subject, locale).name));
  return groups.map((managed, index) => {
    const firstName = managed.teacherName.split(' ')[0];
    return {
      managed,
      initials: initials[index],
      detail: managed.group.label ? `${managed.group.label} · ${firstName}` : firstName,
      title: subjectLine(managed, locale),
    };
  });
}

/**
 * The students as a spreadsheet opens them (CSV with «;», as Excel in Spanish reads it): name,
 * email, whether they are in the class and in each group.
 */
export function rosterCsv(
  rows: readonly RosterStudent[],
  columns: readonly RosterColumn[],
): string {
  const yes = $localize`:@@classList.csv.yes:Sí`;
  const no = $localize`:@@classList.csv.no:No`;
  const head = [
    $localize`:@@classList.csv.name:Nombre`,
    $localize`:@@classList.csv.email:Correo`,
    $localize`:@@classList.csv.member:En la clase`,
    ...columns.map(({ title }) => title),
  ];
  const lines = rows.map((row) => [
    row.student.name,
    row.student.email,
    row.member ? yes : no,
    ...columns.map(({ managed }) => (row.groupIds.includes(managed.group.id) ? yes : no)),
  ]);
  return toCsv([head, ...lines]);
}

/** «1.º DAW A 2026-27.csv»: a slash is not allowed in the name of a file. */
export function rosterFileName(className: string, schoolYear: string): string {
  return `${className} ${schoolYear.replace('/', '-')}.csv`;
}
