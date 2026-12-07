import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import type { TutorReport } from '../../data/tutor-report';
import { reportedTurn, tutorReport } from '../../data/tutor-report-testing';
import { TutorReportDialog } from './tutor-report-dialog';
import { TutorReportsStore } from './tutor-reports-store';

describe('TutorReportDialog (7.4k5)', () => {
  async function renderDialog(
    report: TutorReport = tutorReport(),
    review: TutorReportsStore['review'] = () => Promise.resolve('2026-12-07T12:00:00.000Z'),
  ) {
    const close = vi.fn();
    const reviewed = vi.fn(review);
    await render(TutorReportDialog, {
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: report },
        { provide: MatDialogRef, useValue: { close } },
        { provide: TutorReportsStore, useValue: { review: reviewed } },
      ],
    });
    return { close, reviewed, user: userEvent.setup() };
  }

  function detail(term: string): string | undefined {
    return screen.getByText(term).nextElementSibling?.textContent?.trim();
  }

  it('says who sent it, from where and with what, and that it is still to review', async () => {
    await renderDialog(tutorReport({ language: 'ca' }));

    expect(screen.getByRole('heading', { name: 'Informe de Lucía Martín Gómez' })).toBeTruthy();
    expect(detail('Dónde')).toBe('Conversación general, en Ejercicios');
    expect(detail('Idioma')).toBe('catalán');
    expect(detail('Versión')).toBe('0.9.0');
    expect(detail('Navegador')).toBe('Firefox');
    expect(detail('Revisado')).toBe('Todavía no');
    expect(screen.queryByText('Intento')).toBeNull();
    expect(screen.getByText('Sin comentario')).toBeTruthy();
  });

  it('shows each turn as the student saw it, with what answered, looked up and did', async () => {
    const results = [{ name: 'getMyProgress', arguments: {}, result: { left: 3 } }];
    await renderDialog(
      tutorReport({
        conversation: 'exercise',
        attemptId: 'attempt-9',
        page: undefined,
        comment: 'Me dio la solución',
        turns: [
          reportedTurn({
            queries: ['getMyProgress', 'getMyAttempts'],
            results,
            actions: [
              { name: 'navigate', arguments: { page: 'settings' }, status: 'pending' },
              { name: 'openGuide', arguments: {}, status: 'done' },
            ],
          }),
          reportedTurn({
            trigger: 'hint',
            studentMessage: null,
            hintLevel: 2,
            answer: 'Mira el índice.',
            promptVersion: undefined,
            model: undefined,
          }),
          reportedTurn({ trigger: 'proactive', studentMessage: null, failed: true, answer: '' }),
        ],
      }),
    );

    expect(detail('Intento')).toBe('attempt-9');
    expect(screen.getByText('Me dio la solución')).toBeTruthy();
    const [question, hint, proactive] = screen.getAllByRole('listitem');
    expect(question.textContent).toMatch(/· g3\s+· flash/);
    expect(question.textContent).toContain('Alumno: ¿Cuántos me quedan?');
    expect(question.textContent).toContain('Tutor: Te quedan tres.');
    expect(question.textContent).toContain('Consultas:getMyProgress, getMyAttempts');
    expect(question.textContent).toContain('Lo que devolvió');
    expect(question.querySelector('pre')?.textContent).toBe(JSON.stringify(results, null, 2));
    expect(question.textContent).toContain('Acción (pending):navigate {"page":"settings"}');
    expect(question.textContent).toMatch(/Acción \(done\):openGuide\s*$/);
    expect(hint.textContent).not.toContain('g3');
    expect(hint.textContent).toContain('Pidió una pista.');
    expect(hint.textContent).toContain('Tutor (pista 2 de 3): Mira el índice.');
    expect(hint.textContent).not.toContain('Consultas');
    expect(hint.querySelector('details')).toBeNull();
    expect(proactive.textContent).toContain('El tutor intervino sin que se lo pidiera.');
    expect(proactive.textContent).toContain('La respuesta no llegó.');
    expect(proactive.textContent).not.toContain('Tutor:');
  });

  it('draws what the tutor drew under the turn, as the student saw it (7.4k4b)', async () => {
    const deadlines = {
      deadlines: [{ title: 'Suma', subject: 'Programación', due: 'lunes', daysLeft: 0 }],
    };
    await renderDialog(
      tutorReport({
        turns: [
          reportedTurn({
            actions: [
              {
                name: 'showData',
                arguments: { query: 'getDeadlines', as: 'table' },
                status: 'done',
                data: deadlines,
              },
            ],
          }),
        ],
      }),
    );

    const table = screen.getByRole('table', { name: 'Tus fechas de entrega' });
    expect(table.textContent).toContain('Hoy');
    expect(screen.getByRole('listitem').textContent).toContain('Acción (done):showData');
  });

  it('marks it as reviewed and closes with the time, which the list shows', async () => {
    let finish!: (at: string) => void;
    const { close, reviewed, user } = await renderDialog(
      tutorReport(),
      () => new Promise((resolve) => (finish = resolve)),
    );

    await user.click(screen.getByRole('button', { name: 'Marcar como revisado' }));

    expect(reviewed).toHaveBeenCalledWith('report-1');
    expect(screen.getByRole('button', { name: 'Marcando…' }).hasAttribute('disabled')).toBe(true);
    finish('2026-12-07T12:00:00.000Z');
    await vi.waitFor(() => expect(close).toHaveBeenCalledWith('2026-12-07T12:00:00.000Z'));
  });

  it('stays open and says so when it cannot mark it, to try again', async () => {
    const { close, user } = await renderDialog(tutorReport(), () =>
      Promise.reject(new Error('boom')),
    );

    await user.click(screen.getByRole('button', { name: 'Marcar como revisado' }));

    expect((await screen.findByRole('alert')).textContent?.trim()).toBe(
      'No se ha podido marcar como revisado. Inténtalo de nuevo.',
    );
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Marcar como revisado' })).toBeTruthy();
  });

  it('has nothing to mark once reviewed, and closes as it was', async () => {
    await renderDialog(tutorReport({ reviewedAt: '2026-12-07T11:00:00.000Z' }));

    expect(detail('Revisado')).not.toBe('Todavía no');
    expect(screen.queryByRole('button', { name: 'Marcar como revisado' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeTruthy();
  });
});
