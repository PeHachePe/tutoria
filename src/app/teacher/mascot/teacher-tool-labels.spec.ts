import type { ToolRequest } from '../../data/tutor';
import { actionView, queriedText } from '../../student/workspace/tutor/action-labels';
import type { ActionStatus } from '../../student/workspace/tutor-store';
import { TEACHER_TOOL_LABELS } from './teacher-tool-labels';

const view = (call: ToolRequest, status: ActionStatus = 'pending', result?: unknown) =>
  actionView({ call, status, result }, '', TEACHER_TOOL_LABELS);
const open = (args: Record<string, unknown>): ToolRequest => ({
  name: 'openTeacherPage',
  arguments: args,
});
const assign: ToolRequest = {
  name: 'assignExercise',
  arguments: { exercise: 'Suma', block: 'Tema 2' },
};

describe('TEACHER_TOOL_LABELS (7.4o)', () => {
  it('says what the mascot of the teacher looked up, with the student’s queries too', () => {
    expect(
      queriedText(
        ['getTeacherGroups', 'getStuckStudents', 'getBlockProgress', 'getStudentSummary'],
        TEACHER_TOOL_LABELS,
      ),
    ).toBe(
      'Ha consultado tus grupos, quién necesita ayuda, cómo va el grupo, la ficha de un alumno',
    );
    expect(queriedText(['getMyProgress', 'unknown'], TEACHER_TOOL_LABELS)).toBe(
      'Ha consultado tu progreso',
    );
  });

  it.each([
    [{ to: 'student', student: 'Aya Benali' }, 'person', 'Abrir la ficha de Aya Benali'],
    [
      { to: 'student', student: 'Aya Benali', attempt: 'a1' },
      'visibility',
      'Abrir el intento de Aya Benali',
    ],
    [{ to: 'live', attempt: 'a1' }, 'visibility', 'Abrir el detalle del intento'],
    [{ to: 'live', group: '1.º DAW A' }, 'sensors', 'Abrir En vivo de 1.º DAW A'],
    [{ to: 'history' }, 'insights', 'Abrir Histórico'],
    [{ to: 'exercises' }, 'assignment', 'Abrir Ejercicios'],
    [{ to: 'blocks' }, 'view_agenda', 'Abrir Bloques'],
    [{ to: 'groups' }, 'groups', 'Abrir Grupos'],
  ])('offers to open %o with its button', (args, icon, text) => {
    expect(view(open(args))).toEqual({ kind: 'button', icon, text });
    // Once done, the button it was, with its tick, as the student’s pages
    expect(view(open(args), 'done')).toEqual({ kind: 'note', icon: 'check', text, undo: false });
  });

  it('says it as the student’s, when it failed or was offered in an earlier visit', () => {
    expect(view(open({ to: 'groups' }), 'failed').text).toBe('No se ha podido hacer: Abrir Grupos');
    expect(view(open({ to: 'groups' }), 'past').text).toBe('Te propuso: Abrir Grupos');
  });

  it('opens the page of nobody without a name', () => {
    expect(view(open({ to: 'student' })).text).toBe('Abrir la ficha de ');
  });

  it('offers to assign, and says whether it was assigned', () => {
    expect(view(assign)).toEqual({
      kind: 'button',
      icon: 'playlist_add',
      text: 'Asignar «Suma» a «Tema 2»',
    });
    expect(view(assign, 'done', { assigned: true }).text).toBe('«Suma» asignado a «Tema 2»');
    expect(view(assign, 'done', { assigned: false }).text).toBe('Sin asignar: no ha cambiado nada');
  });

  it('leaves a tool it does not know to the chat, which says its name', () => {
    const unknown: ToolRequest = { name: 'somethingNew', arguments: {} };

    expect(view(unknown)).toEqual({ kind: 'button', icon: 'play_arrow', text: 'somethingNew' });
    expect(view(unknown, 'done').text).toBe('somethingNew');
    expect(TEACHER_TOOL_LABELS.query('somethingNew')).toBeUndefined();
  });
});
