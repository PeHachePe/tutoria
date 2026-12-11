import { Clipboard } from '@angular/cdk/clipboard';
import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { provideSessionOf, restoreSession } from '../../auth/auth-testing';
import { appTool, ToolRegistry } from '../../core/tools/app-tool';
import { AttemptService } from '../../data/attempt-service';
import { DataError } from '../../data/data-error';
import { GroupService, type ManagedClass, type RosterStudent } from '../../data/group-service';
import type { TeacherTutorRequest, TutorEvent } from '../../data/tutor';
import { TEACHER_TOOL } from '../../data/tutor/teacher-tools';
import { TutorService } from '../../data/tutor-service';
import { TutorPanel } from '../../student/workspace/tutor/tutor-panel';
import { TutorStore } from '../../student/workspace/tutor-store';
import { provideTeacherMascotArea, teacherPageAt } from './teacher-mascot-area';

const AYA = { id: 'student-aya', name: 'Aya Benali Haddad', email: 'aya@tutoria.test' };
const NORA = { id: 'student-nora', name: 'Nora Vidal', email: 'nora@tutoria.test' };

describe('teacherPageAt', () => {
  it.each([
    ['/docente/en-vivo', 'live'],
    ['/docente/en-vivo?grupo=g1', 'live'],
    ['/docente/historico', 'history'],
    ['/docente/ejercicios', 'exercises'],
    ['/docente/bloques', 'blocks'],
    ['/docente/grupos#nuevo', 'groups'],
    ['/docente/alumnos/s1', 'student'],
  ])('%s is %s', (url, page) => {
    expect(teacherPageAt(url)).toBe(page);
  });

  it.each([
    '/docente/en-vivo/attempt-1',
    '/docente/ejercicios/nuevo',
    '/docente/alumnos',
    '/docente/alumnos/s1/attempt-1',
    '/docente',
    '/alumno',
    '/admin/usuarios',
  ])('%s is none the mascot opens alone', (url) => {
    expect(teacherPageAt(url)).toBeUndefined();
  });
});

describe('the mascot of the teacher (7.4o, D-174)', () => {
  let converseAsTeacher: ReturnType<typeof vi.fn<TutorService['converseAsTeacher']>>;
  let listClasses: ReturnType<typeof vi.fn<GroupService['listClasses']>>;
  const summary = vi.fn((args: { student: string }) => ({
    student: args.student,
    studentId: AYA.id,
    groups: [],
  }));

  beforeEach(() => {
    summary.mockClear();
    converseAsTeacher = vi.fn<TutorService['converseAsTeacher']>(answering(['Vale.']));
    listClasses = vi.fn<GroupService['listClasses']>(() =>
      Promise.resolve([{ schoolClass: { id: 'class-1' } } as ManagedClass]),
    );
  });

  async function renderPanel() {
    const view = await render(TutorPanel, {
      inputs: { minimizable: true },
      providers: [
        ...provideSessionOf('teacher'),
        TutorStore,
        provideTeacherMascotArea(),
        { provide: AttemptService, useValue: {} },
        { provide: TutorService, useValue: { converseAsTeacher } },
        {
          provide: GroupService,
          useValue: {
            listClasses,
            listRoster: () =>
              Promise.resolve([AYA, NORA].map((student) => ({ student }) as RosterStudent)),
          },
        },
      ],
      routes: [{ path: '**', children: [] }],
    });
    TestBed.inject(ToolRegistry).register(
      appTool(TEACHER_TOOL.getStudentSummary, summary),
      TestBed.inject(DestroyRef),
    );
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/docente/en-vivo');
    await restoreSession();
    await view.fixture.whenStable();
    return view;
  }

  function conversation(): HTMLElement {
    return screen.getByRole('group', { name: 'Conversación con el tutor' });
  }

  async function ask(question: string): Promise<void> {
    await userEvent.type(screen.getByRole('textbox', { name: 'Pregunta al tutor' }), question);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar la pregunta' }));
  }

  it('says what it is for and suggests the teacher’s questions, without voice', async () => {
    await renderPanel();

    expect(screen.getByText('¡Hola, Usuario!')).toBeTruthy();
    expect(screen.getByText(/Los nombres de tus alumnos no salen de tu navegador/)).toBeTruthy();
    const suggestions = within(screen.getByRole('list', { name: 'Preguntas sugeridas' }));
    expect(suggestions.getAllByRole('button').map((button) => button.textContent?.trim())).toEqual([
      '¿Quién necesita ayuda ahora?',
      '¿Cómo va mi grupo por bloques?',
      '¿Qué grupos tengo?',
    ]);
    expect(screen.queryByRole('button', { name: 'Dictar' })).toBeNull();
  });

  it('asks as the teacher, kept only in the tab, with the page it is on', async () => {
    await renderPanel();

    await userEvent.click(screen.getByRole('button', { name: '¿Quién necesita ayuda ahora?' }));

    expect(converseAsTeacher).toHaveBeenCalledWith(
      expect.objectContaining({
        message: '¿Quién necesita ayuda ahora?',
        session: [],
        page: 'live',
      }),
    );
    expect(await within(conversation()).findByText('Vale.')).toBeTruthy();
    // Neither «¿Te ha ayudado?» nor «Informar de un problema»: those are the student’s
    expect(screen.queryByText('¿Te ha ayudado?')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    expect(await screen.findByRole('menuitem', { name: 'Copiar la conversación' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Informar de un problema' })).toBeNull();
  });

  it('sends no page from one it cannot open alone', async () => {
    await renderPanel();
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/docente/en-vivo/attempt-1');

    await ask('Hola');

    expect(converseAsTeacher.mock.lastCall?.[0]).not.toHaveProperty('page');
  });

  it('never lets the model see the names of the students, and shows them back', async () => {
    converseAsTeacher
      .mockImplementationOnce(async function* (): AsyncGenerator<TutorEvent> {
        yield {
          type: 'query',
          calls: [{ name: 'getStudentSummary', arguments: { student: 'Alumno 1' } }],
        };
      })
      .mockImplementationOnce(
        answering(
          ['Alumno 1 va bien.'],
          [
            { name: 'openTeacherPage', arguments: { to: 'student', student: 'Alumno 1' } },
            { name: 'openTeacherPage', arguments: { to: 'live' } },
          ],
        ),
      );
    await renderPanel();

    await ask('¿Cómo va Aya?');

    expect(await within(conversation()).findByText('Aya Benali Haddad va bien.')).toBeTruthy();
    const [[first], [second]] = converseAsTeacher.mock.calls as [TeacherTutorRequest][];
    expect(first.message).toBe('¿Cómo va Alumno 1?');
    // The tool of the area reads the real name; the model gets the data with the alias
    expect(summary).toHaveBeenCalledWith({ student: 'Aya Benali Haddad' }, expect.anything());
    expect(second.results).toEqual([
      {
        name: 'getStudentSummary',
        arguments: { student: 'Alumno 1' },
        result: { student: 'Alumno 1', studentId: 'Alumno 1', groups: [] },
      },
    ]);
    expect(JSON.stringify(converseAsTeacher.mock.calls)).not.toMatch(/Aya|Benali|student-aya/);
    // In words of the area; and the button to the page it is on goes (D-143)
    expect(screen.getByText('Ha consultado la ficha de un alumno')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Abrir la ficha de Aya Benali Haddad' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abrir En vivo' })).toBeNull();
  });

  it('copies the conversation in the words of the area', async () => {
    converseAsTeacher.mockImplementationOnce(
      answering(['Mira.'], [{ name: 'openTeacherPage', arguments: { to: 'groups' } }]),
    );
    await renderPanel();
    const copy = vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(true);

    await ask('Abre Grupos');
    await within(conversation()).findByText('Mira.');
    await userEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Copiar la conversación' }));

    expect(copy.mock.calls[0][0]).toContain('Botón: Abrir Grupos');
  });

  it('sends nothing while it cannot read the names, and reads them again', async () => {
    listClasses.mockRejectedValueOnce(new DataError('network', 'Offline'));
    await renderPanel();

    await ask('¿Cómo va Nora?');

    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(converseAsTeacher).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await within(conversation()).findByText('Vale.')).toBeTruthy();
    expect(converseAsTeacher.mock.lastCall?.[0].message).toBe('¿Cómo va Alumno 1?');
    expect(listClasses).toHaveBeenCalledTimes(2);
  });
});

/** An answer of the tutor, with its actions. */
function answering(
  text: string[],
  actions?: { name: string; arguments: Record<string, unknown> }[],
): () => AsyncGenerator<TutorEvent> {
  return async function* () {
    yield {
      type: 'meta',
      emotion: 'joy',
      intensity: 1,
      hintLevel: 1,
      ...(actions ? { actions } : {}),
    };
    for (const chunk of text) yield { type: 'delta', text: chunk };
    yield { type: 'done', interactionId: null, silent: false };
  };
}
