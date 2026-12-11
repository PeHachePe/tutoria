import type { AppLocale } from '../../core/i18n/locale';

/** A student whose name the model must not see: their id and their name. */
export interface NamedStudent {
  readonly id: string;
  readonly name: string;
}

/** How the model knows a student (D-174): «Alumno 3», in the language of the interface. */
export const ALIAS_WORDS: Readonly<Record<AppLocale, string>> = {
  es: 'Alumno',
  en: 'Student',
  ca: 'Alumne',
};

/** A word of a text, accents included however they are written. */
const WORD = /\p{L}[\p{L}\p{M}]*/gu;

/** What may join the words of one name: only spaces, never a comma or a full stop. */
const BETWEEN_WORDS = /^\s+$/;

/**
 * Words that join the parts of a name («Juan de la Cruz», «Ortega y Gasset»): inside a name they
 * belong to it, but alone they name nobody, and a name never starts or ends with them.
 */
const PARTICLES = new Set([
  'de',
  'del',
  'la',
  'las',
  'los',
  'el',
  'y',
  'i',
  'e',
  'da',
  'das',
  'do',
  'dos',
  'van',
  'von',
  'der',
  'den',
  'di',
  'du',
  'le',
  'les',
]);

/**
 * The shortest word that names a student alone, as the tools of the teacher search them (D-173):
 * shorter, it would take too many words of the language for a name. With a longer one, it counts.
 */
const MIN_NAME_WORD = 3;

/**
 * «Alumno 3» in what the model writes, in any of the three languages, as a girl and with the article
 * it may put before it, which a name does not take: «del Alumno 3» is «de Aya Benali».
 */
const ALIAS = /(?:\b(del|al|el|la|the)\s+|\b(l)['’])?\b(?:alumn[oae]|student)\s+(\d+)\b/giu;

/** The fields of the teacher's tools that hold a student (7.4l): their name, their id, a list. */
const NAME_FIELD = 'student';
const ID_FIELD = 'studentId';
const NAMES_FIELD = 'stuck';

interface KnownStudent {
  readonly id?: string;
  readonly name: string;
  /** The name without accents or capitals, its words joined by one space. */
  readonly full: string;
  readonly words: ReadonlySet<string>;
}

interface Token {
  readonly start: number;
  readonly end: number;
  readonly word: string;
}

interface Run {
  readonly first: number;
  readonly last: number;
  readonly students: readonly KnownStudent[];
}

/**
 * The aliases of the students in the teacher's mascot (7.4o, D-174): before anything leaves the tab,
 * the names of the students (whole or in part, as the teacher writes them) and their ids become
 * «Alumno 3»; in what comes back, «Alumno 3» is the name again. Each student keeps their number for
 * as long as the page, numbered as they appear, and the table never leaves the tab: neither our
 * server nor the provider of the AI sees a name.
 */
export class StudentAliases {
  private readonly students: KnownStudent[] = [];
  private readonly numbers = new Map<KnownStudent, number>();
  private readonly byNumber = new Map<number, KnownStudent>();
  private readonly word: string;
  private readonly list: Intl.ListFormat;

  constructor(locale: AppLocale) {
    this.word = ALIAS_WORDS[locale];
    this.list = new Intl.ListFormat(locale, { type: 'disjunction' });
  }

  /** The students of the teacher's groups, whose names it hides; it never forgets one. */
  learn(students: readonly NamedStudent[]): void {
    for (const { id, name } of students) {
      if (!this.students.some((known) => known.id === id)) this.students.push(known(name, id));
    }
  }

  /**
   * What the teacher wrote or read: every name or part of one, without accents or capitals, as an
   * alias; a part that several students share, as all of them («Alumno 1 o Alumno 2»).
   */
  text(text: string): string {
    return this.replaceNames(text, false);
  }

  /**
   * What a query gave: the fields that hold a student, and any whole name in a text (a tool that
   * asks which of several students), as an alias. A part of a name is left: a title or a block may
   * have that word.
   */
  data(value: unknown): unknown {
    if (typeof value === 'string') return this.replaceNames(value, true);
    if (Array.isArray(value)) return value.map((item) => this.data(item));
    if (!isRecord(value)) return value;
    const name = value[NAME_FIELD];
    const id = value[ID_FIELD];
    const student =
      typeof name === 'string'
        ? this.studentNamed(name, typeof id === 'string' ? id : undefined)
        : undefined;
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        if (student && (key === NAME_FIELD || key === ID_FIELD)) return [key, this.alias(student)];
        if (key === NAMES_FIELD && Array.isArray(item)) {
          return [
            key,
            item.map((each) =>
              typeof each === 'string' ? this.alias(this.studentNamed(each)) : this.data(each),
            ),
          ];
        }
        return [key, this.data(item)];
      }),
    );
  }

  /** What the model wrote, or the arguments of its calls: each alias it was given, a name again. */
  restore<T>(value: T): T {
    if (typeof value === 'string') return this.restoreText(value) as T;
    if (Array.isArray(value)) return value.map((item: unknown) => this.restore(item)) as T;
    if (!isRecord(value)) return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, this.restore(item)]),
    ) as T;
  }

  private restoreText(text: string): string {
    return text.replace(
      ALIAS,
      (match, article: string | undefined, _elided: string | undefined, number: string) => {
        const student = this.byNumber.get(Number(number));
        if (!student) return match;
        return contraction(article) + student.name;
      },
    );
  }

  /** The text with each name found as its aliases; only whole names, with `whole`. */
  private replaceNames(text: string, whole: boolean): string {
    const tokens = [...text.matchAll(WORD)].map((match): Token => ({
      start: match.index,
      end: match.index + match[0].length,
      word: normalized(match[0]),
    }));
    let replaced = '';
    let from = 0;
    for (let at = 0; at < tokens.length; at++) {
      const run = this.runAt(tokens, text, at, whole);
      if (!run) continue;
      replaced += text.slice(from, tokens[run.first].start) + this.aliases(run.students);
      from = tokens[run.last].end;
      at = run.last;
    }
    return replaced + text.slice(from);
  }

  /**
   * The longest name, or part of one, that starts at that word: words in a row that one student at
   * least has, with one long enough among them and no particle at its ends. If it is someone's whole
   * name, theirs; with `whole`, only that.
   */
  private runAt(tokens: readonly Token[], text: string, at: number, whole: boolean): Run | null {
    let students = this.students.filter((student) => student.words.has(tokens[at].word));
    let first: number | undefined;
    let long = false;
    let longest: Run | null = null;
    let exact: Run | null = null;
    for (let index = at; index < tokens.length && students.length > 0; index++) {
      const { word } = tokens[index];
      if (index > at) {
        if (!BETWEEN_WORDS.test(text.slice(tokens[index - 1].end, tokens[index].start))) break;
        students = students.filter((student) => student.words.has(word));
        if (students.length === 0) break;
      }
      if (PARTICLES.has(word)) continue;
      first ??= index;
      long ||= word.length >= MIN_NAME_WORD;
      if (!long) continue;
      longest = { first, last: index, students };
      const said = tokens
        .slice(first, index + 1)
        .map((token) => token.word)
        .join(' ');
      const named = students.filter((student) => student.full === said);
      if (named.length > 0) exact = { first, last: index, students: named };
    }
    if (whole) return exact;
    if (exact && exact.last === longest?.last) return exact;
    return longest;
  }

  /** The student with that id or, without one, with that whole name; one never seen, learnt. */
  private studentNamed(name: string, id?: string): KnownStudent {
    const full = normalized(name);
    const found = this.students.find((student) =>
      id === undefined ? student.full === full : student.id === id,
    );
    if (found) return found;
    const learnt = known(name, id);
    this.students.push(learnt);
    return learnt;
  }

  private aliases(students: readonly KnownStudent[]): string {
    return this.list.format(students.map((student) => this.alias(student)));
  }

  private alias(student: KnownStudent): string {
    let number = this.numbers.get(student);
    if (number === undefined) {
      number = this.numbers.size + 1;
      this.numbers.set(student, number);
      this.byNumber.set(number, student);
    }
    return `${this.word} ${number}`;
  }
}

function known(name: string, id?: string): KnownStudent {
  const words = [...name.matchAll(WORD)].map((match) => normalized(match[0]));
  return {
    ...(id === undefined ? {} : { id }),
    name,
    full: words.join(' '),
    words: new Set(words),
  };
}

/** A word without its accents or capitals: «María» is «maria». */
function normalized(word: string): string {
  return word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** What is left of the article before an alias: «del» is «de», «al» is «a», the rest go. */
function contraction(article: string | undefined): string {
  switch (article?.toLowerCase()) {
    case 'del':
      return `${article?.[0]}e `;
    case 'al':
      return `${article?.[0]} `;
    default:
      return '';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
