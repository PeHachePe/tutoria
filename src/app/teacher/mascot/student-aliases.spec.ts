import { StudentAliases } from './student-aliases';

const AYA = { id: '00000000-0000-4000-8000-000000000001', name: 'Aya Benali' };
const MARIA_LOPEZ = { id: '00000000-0000-4000-8000-000000000002', name: 'María López' };
const MARIA_RUIZ = { id: '00000000-0000-4000-8000-000000000003', name: 'María Ruiz' };
const JUAN = { id: '00000000-0000-4000-8000-000000000004', name: 'Juan de la Cruz' };
const LI = { id: '00000000-0000-4000-8000-000000000005', name: 'Li Wei' };

function aliases(locale: 'es' | 'en' | 'ca' = 'es'): StudentAliases {
  const known = new StudentAliases(locale);
  known.learn([AYA, MARIA_LOPEZ, MARIA_RUIZ, JUAN, LI]);
  return known;
}

describe('StudentAliases', () => {
  describe('text', () => {
    it('changes a whole name for an alias, numbered as they appear', () => {
      const known = aliases();
      expect(known.text('¿Cómo va María Ruiz? ¿Y Aya Benali?')).toBe(
        '¿Cómo va Alumno 1? ¿Y Alumno 2?',
      );
      expect(known.text('Abre la ficha de Aya Benali')).toBe('Abre la ficha de Alumno 2');
    });

    it('finds a name without its accents or capitals, and a part of it', () => {
      const known = aliases();
      expect(known.text('como va maria lopez')).toBe('como va Alumno 1');
      expect(known.text('¿y benali?')).toBe('¿y Alumno 2?');
      expect(known.text('¿Y Aya?')).toBe('¿Y Alumno 2?');
    });

    it('names every student a part may be, in the language of the interface', () => {
      expect(aliases().text('¿Cómo va María?')).toBe('¿Cómo va Alumno 1 o Alumno 2?');
      expect(aliases('en').text('How is María doing?')).toBe(
        'How is Student 1 or Student 2 doing?',
      );
      expect(aliases('ca').text('Com va Maria?')).toBe('Com va Alumne 1 o Alumne 2?');
    });

    it('takes the whole name when it is one of them exactly', () => {
      const known = new StudentAliases('es');
      known.learn([AYA, { id: 'x', name: 'Aya Benali Haddad' }]);
      expect(known.text('Aya Benali')).toBe('Alumno 1');
      expect(known.text('Aya Benali Haddad')).toBe('Alumno 2');
    });

    it('keeps the particles of a name, but never takes them alone', () => {
      const known = aliases();
      expect(known.text('¿Cómo va Juan de la Cruz?')).toBe('¿Cómo va Alumno 1?');
      expect(known.text('El tema de la semana')).toBe('El tema de la semana');
      expect(known.text('Juan de la semana')).toBe('Alumno 1 de la semana');
    });

    it('only takes whole words, of three letters or more', () => {
      const known = aliases();
      expect(known.text('Ayala y Mariano')).toBe('Ayala y Mariano');
      expect(known.text('¿Cómo va Li?')).toBe('¿Cómo va Li?');
      expect(known.text('¿Cómo va Li Wei?')).toBe('¿Cómo va Alumno 1?');
    });

    it('does not join names across punctuation', () => {
      expect(aliases().text('Aya, María Ruiz')).toBe('Alumno 1, Alumno 2');
    });
  });

  describe('data', () => {
    it('hides the names and ids of the students, wherever they are', () => {
      const known = aliases();
      const stuck = [
        {
          group: '1.º DAW A · Programación',
          students: [
            {
              student: 'Aya Benali',
              studentId: AYA.id,
              exercise: 'Suma',
              waitingMinutes: 12,
              attemptId: 'attempt-1',
            },
          ],
        },
      ];
      expect(known.data(stuck)).toEqual([
        {
          group: '1.º DAW A · Programación',
          students: [
            {
              student: 'Alumno 1',
              studentId: 'Alumno 1',
              exercise: 'Suma',
              waitingMinutes: 12,
              attemptId: 'attempt-1',
            },
          ],
        },
      ]);
    });

    it('hides a student it did not know, by the fields that name one', () => {
      const known = aliases();
      const progress = {
        stuck: ['Nora Vidal', 'Aya Benali'],
        deadlines: [{ missing: [{ student: 'Pau Serra', pending: 2 }] }],
        summary: { student: 'Iker Sanz', studentId: 'id-iker' },
      };
      expect(known.data(progress)).toEqual({
        stuck: ['Alumno 1', 'Alumno 2'],
        deadlines: [{ missing: [{ student: 'Alumno 3', pending: 2 }] }],
        summary: { student: 'Alumno 4', studentId: 'Alumno 4' },
      });
      // Learnt there, also in a text
      expect(known.text('¿Y Nora?')).toBe('¿Y Alumno 1?');
    });

    it('walks a list of the stuck that is not of names as any other data', () => {
      expect(aliases().data({ stuck: [{ student: 'Aya Benali', minutes: 3 }] })).toEqual({
        stuck: [{ student: 'Alumno 1', minutes: 3 }],
      });
    });

    it('hides the whole names in a sentence, but not a part that may be a word', () => {
      const known = aliases();
      expect(known.data({ error: 'Several students match: María López, María Ruiz' })).toEqual({
        error: 'Several students match: Alumno 1, Alumno 2',
      });
      expect(known.data({ title: 'El mayor de María', blocks: 3, visible: true })).toEqual({
        title: 'El mayor de María',
        blocks: 3,
        visible: true,
      });
    });
  });

  describe('restore', () => {
    it('puts the names back in what the model writes', () => {
      const known = aliases();
      known.text('Aya Benali y María Ruiz');
      expect(known.restore('Alumno 1 lleva 12 min; alumno 2, 3 min.')).toBe(
        'Aya Benali lleva 12 min; María Ruiz, 3 min.',
      );
    });

    it('reads the alias in any of the languages, as a girl and with its article', () => {
      const known = aliases();
      known.text('Aya Benali');
      expect(known.restore('El Alumno 1 y la alumna 1')).toBe('Aya Benali y Aya Benali');
      expect(known.restore('la ficha del Alumno 1, dile al alumno 1')).toBe(
        'la ficha de Aya Benali, dile a Aya Benali',
      );
      expect(known.restore("Del Alumno 1; l'Alumne 1; the Student 1's")).toBe(
        "De Aya Benali; Aya Benali; Aya Benali's",
      );
    });

    it('leaves an alias it never gave', () => {
      const known = aliases();
      known.text('Aya Benali');
      expect(known.restore('Alumno 12 y Alumno 2')).toBe('Alumno 12 y Alumno 2');
    });

    it('restores the arguments of a call, and leaves the rest', () => {
      const known = aliases();
      known.text('Aya Benali');
      expect(known.restore({ to: 'student', student: 'Alumno 1', limit: 3 })).toEqual({
        to: 'student',
        student: 'Aya Benali',
        limit: 3,
      });
      expect(known.restore([null, 'Alumno 1'])).toEqual([null, 'Aya Benali']);
    });
  });

  it('learns again without forgetting the aliases it gave', () => {
    const known = aliases();
    known.text('Aya Benali');
    known.learn([AYA, { id: 'id-nora', name: 'Nora Vidal' }]);
    expect(known.text('Nora y Aya')).toBe('Alumno 2 y Alumno 1');
  });
});
