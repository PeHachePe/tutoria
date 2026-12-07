import type { Subject } from '../../data/subject';
import { filterSubjects, subjectRows } from './subject-list';

const PROGRAMMING: Subject = {
  id: 'prog',
  name: 'Programación básica',
  sourceLocale: 'es',
  translations: { en: { name: 'Programming basics' } },
};
const DATABASES: Subject = { id: 'db', name: 'Databases', sourceLocale: 'en', translations: {} };
const INTERFACES: Subject = {
  id: 'di',
  name: 'Desarrollo de interfaces',
  sourceLocale: 'es',
  translations: { en: { name: 'Interface design' }, ca: { name: "Desenvolupament d'interfícies" } },
};

describe('subject list', () => {
  describe('filterSubjects', () => {
    it('keeps them all without a search, even made of spaces', () => {
      expect(filterSubjects([PROGRAMMING, DATABASES], '')).toEqual([PROGRAMMING, DATABASES]);
      expect(filterSubjects([PROGRAMMING, DATABASES], '   ')).toEqual([PROGRAMMING, DATABASES]);
    });

    it('finds every word in the name of any language, without accents nor capitals', () => {
      expect(filterSubjects([PROGRAMMING, DATABASES, INTERFACES], 'programacion')).toEqual([
        PROGRAMMING,
      ]);
      expect(filterSubjects([PROGRAMMING, DATABASES, INTERFACES], 'BASICS')).toEqual([PROGRAMMING]);
      expect(
        filterSubjects([PROGRAMMING, DATABASES, INTERFACES], 'interficies desenvolupament'),
      ).toEqual([INTERFACES]);
      expect(filterSubjects([PROGRAMMING, DATABASES, INTERFACES], 'datos web')).toEqual([]);
    });
  });

  describe('subjectRows', () => {
    it('names each one in the language of the interface, by name, with its languages', () => {
      const rows = subjectRows([PROGRAMMING, DATABASES, INTERFACES], 'en');

      expect(rows.map((row) => row.name)).toEqual([
        'Databases',
        'Interface design',
        'Programming basics',
      ]);
      expect(rows[2]).toMatchObject({
        subject: PROGRAMMING,
        lang: null,
        locales: 'ES · EN',
        localeNames: 'español, inglés',
      });
      expect(rows[1].locales).toBe('ES · EN · CA');
    });

    it('marks the language of a name that is not the one of the interface', () => {
      const [databases] = subjectRows([DATABASES], 'es');

      expect(databases).toMatchObject({ name: 'Databases', lang: 'en', locales: 'EN' });
      expect(databases.localeNames).toBe('inglés');
    });
  });
});
