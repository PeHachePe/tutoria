import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { fireEvent, render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { DataError } from '../../../data/data-error';
import { MAX_REPORT_COMMENT_LENGTH, type TutorReportDraft } from '../../../data/tutor-report';
import { TutorService } from '../../../data/tutor-service';
import { ReportDialog, type ReportDialogData } from './report-dialog';

describe('ReportDialog (7.4k5)', () => {
  async function renderDialog(
    data: Partial<ReportDialogData> = {},
    report: TutorService['report'] = () => Promise.resolve(),
  ) {
    const close = vi.fn();
    const sent = vi.fn(report);
    const draft = vi.fn((comment: string): TutorReportDraft => ({
      conversation: 'general',
      comment,
      turns: [],
      language: 'es',
      appVersion: '0.9.0',
      browser: 'Firefox',
    }));
    await render(ReportDialog, {
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: { general: false, turnCount: 3, draft, ...data } satisfies ReportDialogData,
        },
        { provide: MatDialogRef, useValue: { close } },
        { provide: TutorService, useValue: { report: sent } },
      ],
    });
    return { close, sent, draft, user: userEvent.setup() };
  }

  function comment(): HTMLElement {
    return screen.getByRole('textbox', { name: '¿Qué ha pasado?' });
  }

  it('lists what goes about an exercise, and sends it with what was written', async () => {
    const { close, sent, draft, user } = await renderDialog({ exerciseTitle: 'Suma de un vector' });

    expect(screen.getByRole('heading', { name: 'Informar de un problema' })).toBeTruthy();
    expect(screen.getByText(/Los últimos 3 turnos de esta conversación/)).toBeTruthy();
    expect(
      screen.getByText('El ejercicio («Suma de un vector») y tu intento, sin tu código.'),
    ).toBeTruthy();
    expect(screen.queryByText('La página en la que estás.')).toBeNull();
    expect(screen.getByText(/Lo leerá la administración/)).toBeTruthy();
    expect(screen.queryByText(/Esta conversación solo la veías tú/)).toBeNull();

    await user.type(comment(), 'Me dio la solución');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(draft).toHaveBeenCalledWith('Me dio la solución');
    expect(sent).toHaveBeenCalledWith(expect.objectContaining({ comment: 'Me dio la solución' }));
    expect(close).toHaveBeenCalledWith(true);
  });

  it('warns that the general conversation will be read, and lists its page', async () => {
    await renderDialog({ general: true, turnCount: 1 });

    expect(screen.getByText(/El último turno de esta conversación/)).toBeTruthy();
    expect(screen.getByText('La página en la que estás.')).toBeTruthy();
    expect(
      screen.getByText(
        'Esta conversación solo la veías tú. Al enviar el informe, la administración leerá estos turnos.',
      ),
    ).toBeTruthy();
  });

  it('takes no more than it can keep: the field stops at its length', async () => {
    const { sent, user } = await renderDialog();

    expect(comment().getAttribute('maxlength')).toBe(String(MAX_REPORT_COMMENT_LENGTH));
    await user.click(comment());
    await user.paste('x'.repeat(MAX_REPORT_COMMENT_LENGTH + 1));
    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(sent.mock.calls[0][0].comment).toHaveLength(MAX_REPORT_COMMENT_LENGTH);
  });

  it('says how long it can be if more gets in than the field lets type, and sends nothing', async () => {
    const { sent, user } = await renderDialog();

    fireEvent.input(comment(), { target: { value: 'x'.repeat(MAX_REPORT_COMMENT_LENGTH + 1) } });
    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(
      await screen.findByText(`Como mucho ${MAX_REPORT_COMMENT_LENGTH} caracteres`),
    ).toBeTruthy();
    expect(document.activeElement).toBe(comment());
    expect(sent).not.toHaveBeenCalled();
  });

  it.each([
    ['rate_limited', 'Has enviado muchos informes hoy. Vuelve a probar mañana.'],
    ['network', 'Sin conexión: comprueba la red e inténtalo de nuevo.'],
    ['unavailable', 'No se ha podido enviar. Inténtalo de nuevo.'],
  ] as const)('stays open with what to do when it fails (%s)', async (kind, message) => {
    const { close, user } = await renderDialog({}, () => Promise.reject(new DataError(kind)));

    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    expect((await screen.findByRole('alert')).textContent?.trim()).toBe(message);
    expect(close).not.toHaveBeenCalled();
  });

  it('says it is sending while it does, and fails generically on anything else', async () => {
    let fail!: (reason: unknown) => void;
    const { user } = await renderDialog({}, () => new Promise((_, reject) => (fail = reject)));

    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    const sending = screen.getByRole('button', { name: 'Enviando…' });
    expect(sending.hasAttribute('disabled')).toBe(true);
    fail(new Error('boom'));
    expect((await screen.findByRole('alert')).textContent?.trim()).toBe(
      'No se ha podido enviar. Inténtalo de nuevo.',
    );
  });
});
