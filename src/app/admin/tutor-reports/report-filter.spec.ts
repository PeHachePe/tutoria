import { SEED } from '../../data/mock/fixtures/seed';
import { tutorReport } from '../../data/tutor-report-testing';
import { filterReports } from './report-filter';
import { languageName, reportPlace, turnOpening } from './report-labels';
import { reportedTurn } from '../../data/tutor-report-testing';

const LUCIA = tutorReport({ id: 'l', comment: 'Me dio la solución del bucle' });
const HUGO = tutorReport({
  id: 'h',
  student: { id: 'hugo', name: 'Hugo Sánchez Ferrer' },
  page: undefined,
  reviewedAt: '2026-12-07T11:00:00.000Z',
});
const EXERCISE = tutorReport({
  id: 'e',
  conversation: 'exercise',
  attemptId: 'a1',
  page: undefined,
  exercise: SEED.exercises[2],
});

describe('the reports of the tutor (7.4k5)', () => {
  describe('filterReports', () => {
    it('shows those still to review, those reviewed or all of them', () => {
      const all = [LUCIA, HUGO];

      expect(filterReports(all, { search: '', status: 'pending' }, 'es')).toEqual([LUCIA]);
      expect(filterReports(all, { search: '', status: 'reviewed' }, 'es')).toEqual([HUGO]);
      expect(filterReports(all, { search: '', status: 'all' }, 'es')).toEqual(all);
    });

    it('finds every word in the student, the place or the comment, without accents', () => {
      const all = [LUCIA, HUGO, EXERCISE];
      const search = (text: string) =>
        filterReports(all, { search: text, status: 'all' }, 'es').map((report) => report.id);

      expect(search('lucia bucle')).toEqual(['l']);
      expect(search('hugo general')).toEqual(['h']);
      expect(search('ejercicios')).toEqual(['l']);
      expect(search(SEED.exercises[2].title.split(' ')[0])).toEqual(['e']);
      expect(search('nadie')).toEqual([]);
    });
  });

  describe('reportPlace', () => {
    it('names the exercise in the language of the interface, or the general conversation', () => {
      expect(reportPlace(EXERCISE, 'es')).toBe(`Ejercicio «${SEED.exercises[2].title}»`);
      expect(reportPlace(LUCIA, 'es')).toBe('Conversación general, en Ejercicios');
      expect(reportPlace(tutorReport({ page: 'settings' }), 'es')).toBe(
        'Conversación general, en Ajustes',
      );
      expect(reportPlace(tutorReport({ page: 'data' }), 'es')).toBe(
        'Conversación general, en Datos registrados',
      );
      expect(reportPlace(HUGO, 'es')).toBe('Conversación general');
    });
  });

  describe('turnOpening', () => {
    it('is the question, or how the turn started without one', () => {
      expect(turnOpening(reportedTurn())).toBe('¿Cuántos me quedan?');
      expect(turnOpening(reportedTurn({ trigger: 'hint', studentMessage: null }))).toBe(
        'Pidió una pista.',
      );
      expect(turnOpening(reportedTurn({ trigger: 'proactive', studentMessage: null }))).toBe(
        'El tutor intervino sin que se lo pidiera.',
      );
    });
  });

  describe('languageName', () => {
    it('names the language of the app, or keeps a code it does not know', () => {
      expect(languageName('ca')).toBe('catalán');
      expect(languageName('fr')).toBe('fr');
    });
  });
});
