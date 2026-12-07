import { LOCALE_NAMES } from '../../core/i18n/locale-names';
import { type ContentLocale, subjectName } from '../../data/localized-text';
import type { Subject } from '../../data/subject';
import { searchable } from '../../shared/searchable';
import { CONTENT_LOCALES } from '../../teacher/exercises/exercise-form-model';

/** Subjects in a page of the list: a centre has a few dozen, so most fit in one or two. */
export const SUBJECTS_PAGE_SIZE = 10;

/** A subject of the list, with its name in the language of the interface. */
export interface SubjectRow {
  readonly subject: Subject;
  readonly name: string;
  /** The language of the name when it is not the one of the interface. */
  readonly lang: string | null;
  /** The languages it has a name in, as their codes: «ES · EN». */
  readonly locales: string;
  /** The same, said whole for a screen reader. */
  readonly localeNames: string;
}

/**
 * The subjects whose name, in any language, holds every word searched for, without accents nor
 * capitals (7.4k5): «programacion» finds «Programación básica» and also «Programming basics».
 */
export function filterSubjects(subjects: readonly Subject[], search: string): Subject[] {
  const words = searchable(search).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...subjects];
  return subjects.filter((subject) => {
    // A translation left out has no key: join() writes nothing for it
    const names = [subject.name, ...Object.values(subject.translations).map((t) => t?.name)];
    const text = searchable(names.join(' '));
    return words.every((word) => text.includes(word));
  });
}

/** The rows of the list, by name in the language of the interface. */
export function subjectRows(subjects: readonly Subject[], locale: ContentLocale): SubjectRow[] {
  return subjects
    .map((subject) => {
      const { name, locale: shown } = subjectName(subject, locale);
      const locales = CONTENT_LOCALES.filter(
        (candidate) =>
          candidate === subject.sourceLocale || subject.translations[candidate] !== undefined,
      );
      return {
        subject,
        name,
        lang: shown === locale ? null : shown,
        locales: locales.join(' · ').toUpperCase(),
        localeNames: locales.map((candidate) => LOCALE_NAMES[candidate]).join(', '),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}
