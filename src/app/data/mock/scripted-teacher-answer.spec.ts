import type { ToolResult } from '../tutor';
import { ASSIGN_EXERCISE, TEACHER_TOOL } from '../tutor/teacher-tools';
import { TEACHER_SCRIPTS } from './fixtures/teacher-script';
import { scriptedTeacherAnswer, type TeacherScriptInput } from './scripted-teacher-answer';

const ES = TEACHER_SCRIPTS.es;

function ask(message: string, more: Partial<TeacherScriptInput> = {}) {
  return scriptedTeacherAnswer({ message, language: 'es', ...more });
}

function withResult(
  message: string,
  name: string,
  result: unknown,
  more: Partial<TeacherScriptInput> = {},
) {
  const results: ToolResult[] = [{ name, arguments: {}, result }];
  return ask(message, { results, ...more });
}

const queried = (message: string, more: Partial<TeacherScriptInput> = {}) =>
  ask(message, more).queries;

const stuckStudent = (number: number, kind = 'hints_exhausted') => ({
  student: `Alumno ${number}`,
  exercise: 'Suma',
  block: 'Tema 1',
  reason: { kind },
  waitingMinutes: 10 + number,
  attemptId: `attempt-${number}`,
});

describe('scriptedTeacherAnswer', () => {
  describe('asks for the data of the teacher’s tools, as the model', () => {
    it('who needs help, in any of the languages', () => {
      const stuck = [{ name: TEACHER_TOOL.getStuckStudents.name, arguments: {} }];
      expect(queried('¿Quién necesita ayuda ahora?')).toEqual(stuck);
      expect(queried('Who needs help?', { language: 'en' })).toEqual(stuck);
      expect(queried('Qui necessita ajuda?', { language: 'ca' })).toEqual(stuck);
      expect(ask('¿Quién está atascado?').text).toBe('');
    });

    it('their groups, and first them for «my group»', () => {
      const groups = [{ name: TEACHER_TOOL.getTeacherGroups.name, arguments: {} }];
      expect(queried('¿Qué grupos tengo?')).toEqual(groups);
      expect(queried('¿Cómo va mi grupo por bloques?')).toEqual(groups);
      expect(queried('¿Cómo van los bloques?')).toEqual(groups);
    });

    it('how a group is doing, by its name as written', () => {
      expect(queried('¿Cómo va 1.º DAW A · Programación básica?')).toEqual([
        {
          name: TEACHER_TOOL.getBlockProgress.name,
          arguments: { group: '1.º daw a · programacion basica' },
        },
      ]);
      expect(queried('How is 1.º DAW A doing in Unit 1?', { language: 'en' })).toEqual([
        { name: TEACHER_TOOL.getBlockProgress.name, arguments: { group: '1.º daw a doing' } },
      ]);
    });

    it('a student, only by the alias the model sees', () => {
      expect(queried('¿Cómo trabaja Alumno 3?')).toEqual([
        { name: TEACHER_TOOL.getStudentSummary.name, arguments: { student: 'Alumno 3' } },
      ]);
      expect(queried('¿Cómo trabaja Aya Benali?')).toBeUndefined();
    });
  });

  describe('offers the buttons of the pages', () => {
    it('the page of a student', () => {
      expect(ask('Abre la ficha de Alumno 2')).toMatchObject({
        text: ES.open,
        actions: [
          {
            name: TEACHER_TOOL.openTeacherPage.name,
            arguments: { to: 'student', student: 'Alumno 2' },
          },
        ],
      });
    });

    it.each([
      ['Llévame a En vivo', 'live'],
      ['Abre el histórico', 'history'],
      ['Abre el banco de ejercicios', 'exercises'],
      ['Open the groups', 'groups'],
    ] as const)('«%s» opens %s', (message, to) => {
      expect(ask(message).actions).toEqual([
        { name: TEACHER_TOOL.openTeacherPage.name, arguments: { to } },
      ]);
    });
  });

  describe('assigning', () => {
    it('only in Bloques, where it asks the teacher to confirm', () => {
      expect(ask('Asigna Suma al Tema 2', { page: 'blocks' })).toMatchObject({
        text: ES.assign,
        actions: [{ name: ASSIGN_EXERCISE.name, arguments: { exercise: 'Suma', block: 'Tema 2' } }],
      });
      expect(
        ask('Assign the exercise Sum to block Unit 2.', { language: 'en', page: 'blocks' }).actions,
      ).toEqual([{ name: ASSIGN_EXERCISE.name, arguments: { exercise: 'Sum', block: 'Unit 2' } }]);
    });

    it('elsewhere, takes the teacher to Bloques first', () => {
      expect(ask('Asigna Suma al Tema 2', { page: 'live' })).toMatchObject({
        text: ES.assignElsewhere,
        actions: [{ name: TEACHER_TOOL.openTeacherPage.name, arguments: { to: 'blocks' } }],
      });
      expect(ask('Asigna Suma al Tema 2').text).toBe(ES.assignElsewhere);
    });

    it('says what it can do when it does not see what to assign', () => {
      expect(ask('Asigna', { page: 'blocks' }).text).toBe(ES.answer);
    });
  });

  it('says what it can do for anything else', () => {
    expect(ask('Hola')).toMatchObject({ text: ES.answer, reaction: 'thinking' });
    expect(ask('Hello', { language: 'en' }).text).toBe(TEACHER_SCRIPTS.en.answer);
  });

  describe('answers with the data of its queries', () => {
    const groups = [
      { name: '1.º DAW A', current: true },
      { name: '1.º DAM B', current: true },
      { name: '2.º DAW A', current: false },
    ];

    it('the groups of this school year', () => {
      expect(
        withResult('¿Qué grupos tengo?', TEACHER_TOOL.getTeacherGroups.name, groups).text,
      ).toBe('Este curso tienes estos grupos: 1.º DAW A, 1.º DAM B.');
      expect(withResult('¿Qué grupos tengo?', TEACHER_TOOL.getTeacherGroups.name, []).text).toBe(
        ES.noGroups,
      );
    });

    it('for «my group», asks which of them, or looks at the only one', () => {
      expect(
        withResult('¿Cómo va mi grupo?', TEACHER_TOOL.getTeacherGroups.name, groups).text,
      ).toBe('¿De qué grupo? Este curso tienes 1.º DAW A o 1.º DAM B.');
      expect(
        withResult('¿Cómo va mi grupo?', TEACHER_TOOL.getTeacherGroups.name, [groups[0]]).queries,
      ).toEqual([{ name: TEACHER_TOOL.getBlockProgress.name, arguments: { group: '1.º DAW A' } }]);
    });

    it('who needs help: the first three, with the buttons of the first', () => {
      const answer = withResult('¿Quién?', TEACHER_TOOL.getStuckStudents.name, [
        { students: [stuckStudent(1), stuckStudent(2, 'called')] },
        { students: [stuckStudent(3, 'something_new'), stuckStudent(4)] },
      ]);

      expect(answer.text).toBe(
        'Necesitan ayuda: Alumno 1, 11 min en «Suma» (Tema 1): ha agotado las pistas; ' +
          'Alumno 2, 12 min en «Suma» (Tema 1): te ha llamado; ' +
          'Alumno 3, 13 min en «Suma» (Tema 1): something_new. Y 1 más en En vivo.',
      );
      expect(answer.actions).toEqual([
        {
          name: TEACHER_TOOL.openTeacherPage.name,
          arguments: { to: 'live', attempt: 'attempt-1' },
        },
        {
          name: TEACHER_TOOL.openTeacherPage.name,
          arguments: { to: 'student', student: 'Alumno 1' },
        },
      ]);
      expect(
        withResult('¿Quién?', TEACHER_TOOL.getStuckStudents.name, [{ students: [stuckStudent(1)] }])
          .text,
      ).not.toContain('más');
    });

    it('that nobody needs help', () => {
      expect(
        withResult('¿Quién?', TEACHER_TOOL.getStuckStudents.name, [{ students: [] }]).text,
      ).toBe(ES.nobodyStuck);
    });

    it('how a group is doing, block by block', () => {
      expect(
        withResult('¿Cómo va 1.º DAW A?', TEACHER_TOOL.getBlockProgress.name, {
          group: '1.º DAW A',
          blocks: [
            { title: 'Tema 1', solvedPercent: 60, hintsPerExercise: 1.5 },
            { title: 'Tema 2', solvedPercent: 0, hintsPerExercise: 0 },
          ],
        }).text,
      ).toBe(
        'Así va 1.º DAW A: Tema 1, 60 % resuelto y 1.5 pistas por ejercicio; ' +
          'Tema 2, 0 % resuelto y 0 pistas por ejercicio.',
      );
    });

    it('a student, with the button of their page', () => {
      const answer = withResult('¿Y Alumno 1?', TEACHER_TOOL.getStudentSummary.name, {
        student: 'Alumno 1',
        groups: [{ group: '1.º DAW A', exercises: { total: 12, solved: 5, failing: 2 } }],
      });

      expect(answer.text).toBe(
        'Esto es lo que se ve de Alumno 1: 1.º DAW A, 5 de 12 resueltos y 2 con pruebas que fallan.',
      );
      expect(answer.actions).toEqual([
        {
          name: TEACHER_TOOL.openTeacherPage.name,
          arguments: { to: 'student', student: 'Alumno 1' },
        },
      ]);
    });

    it('that it found nothing, without the error meant for the model', () => {
      expect(
        withResult('¿Y Alumno 9?', TEACHER_TOOL.getStudentSummary.name, {
          error: 'No student matches',
        }).text,
      ).toBe(ES.notFound);
    });
  });
});
