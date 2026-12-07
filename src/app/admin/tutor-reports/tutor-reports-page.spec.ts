import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { provideSessionOf, restoreSession } from '../../auth/auth-testing';
import { provideLocalizedPaginator } from '../../core/i18n/localized-paginator-intl';
import { AdminService } from '../../data/admin-service';
import { DataError } from '../../data/data-error';
import { reportedTurn } from '../../data/tutor-report-testing';
import { ADMIN_ID, DAW_STUDENT_IDS, USERS } from '../../data/mock/fixtures/users';
import { MockAdminService } from '../../data/mock/mock-admin-service';
import { MockDb } from '../../data/mock/mock-db';
import { MockNetwork } from '../../data/mock/mock-network';
import type { MockTutorReport } from '../../data/mock/mock-tables';
import { TutorReportsPage } from './tutor-reports-page';

/** Fourteen reports, a minute apart: the first three reviewed, the sixth with a comment. */
const REPORTS: MockTutorReport[] = Array.from({ length: 14 }, (_, index) => ({
  id: `report-${index}`,
  userId: DAW_STUDENT_IDS[index],
  conversation: 'general',
  page: 'catalog',
  ...(index === 5 ? { comment: 'Me dio la solución del bucle' } : {}),
  turns: [reportedTurn()],
  language: 'es',
  appVersion: '0.9.0',
  browser: 'Firefox',
  createdAt: `2026-12-07T10:${String(index).padStart(2, '0')}:00.000Z`,
  reviewedAt: index < 3 ? '2026-12-07T11:00:00.000Z' : null,
}));

function nameOf(index: number): string {
  return USERS.find((user) => user.id === DAW_STUDENT_IDS[index])!.name;
}

describe('TutorReportsPage (7.4k5)', () => {
  let harness: RouterTestingHarness;

  async function renderReports(
    url = '/admin/informes',
    reports: MockTutorReport[] = REPORTS,
    prepare: (admin: MockAdminService) => void = () => undefined,
  ) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [{ path: 'admin/informes', component: TutorReportsPage }],
          withComponentInputBinding(),
        ),
        provideLocalizedPaginator(),
        provideSessionOf('admin', { id: ADMIN_ID }),
        MockAdminService,
        { provide: AdminService, useExisting: MockAdminService },
      ],
    });
    TestBed.inject(MockNetwork).setLatency({ min: 0, max: 0 });
    const db = TestBed.inject(MockDb);
    db.setSession(ADMIN_ID);
    db.update('tutorReports', () => reports);
    prepare(TestBed.inject(MockAdminService));
    await restoreSession();
    harness = await RouterTestingHarness.create(url);
    await settle();
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      await harness.fixture.whenStable();
    }
  }

  function button(name: string | RegExp): HTMLButtonElement {
    return screen.getByRole('button', { name });
  }

  function list(): HTMLElement {
    return screen.getByRole('list', { name: /informe/ });
  }

  /** The students of the page, in their order, as their «Ver» buttons say them. */
  function students(): string[] {
    return within(list())
      .getAllByRole('button', { name: /^Ver el informe de / })
      .map((view) => view.getAttribute('aria-label')!.replace('Ver el informe de ', ''));
  }

  /** The line over the list, which also names it. */
  function count(): string {
    return document.getElementById('reports-count')!.textContent!.replace(/\s+/g, ' ').trim();
  }

  function url(): string {
    return TestBed.inject(Router).url;
  }

  it('shows those still to review, newest first, ten a page, the page in the URL', async () => {
    await renderReports();

    expect(screen.getByRole('heading', { level: 1, name: 'Informes del tutor' })).toBeTruthy();
    expect(count()).toBe('11 informes de 14');
    expect(students()).toHaveLength(10);
    expect(students()[0]).toBe(nameOf(13));
    expect(within(list()).getAllByText('Sin revisar')).toHaveLength(10);
    expect(within(list()).getByText('Me dio la solución del bucle')).toBeTruthy();
    expect(within(list()).getAllByText('Sin comentario')).toHaveLength(9);

    await userEvent.click(button('Página siguiente'));
    await settle();

    expect(url()).toBe('/admin/informes?pagina=2');
    expect(students()).toEqual([nameOf(3)]);
    // The focus goes back to the list, so the next Tab goes through the new rows
    expect(document.activeElement).toBe(list());

    await userEvent.click(button('Primera página'));
    await settle();
    expect(url()).toBe('/admin/informes');
  });

  it('shows the reviewed ones, or all of them, from the first page', async () => {
    await renderReports('/admin/informes?pagina=2');

    await userEvent.click(screen.getByRole('combobox', { name: 'Estado' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Revisados' }));
    await settle();

    expect(url()).toBe('/admin/informes?estado=revisados');
    expect(count()).toBe('3 informes de 14');
    expect(students()).toEqual([nameOf(2), nameOf(1), nameOf(0)]);
    expect(within(list()).getAllByText('Revisado')).toHaveLength(3);

    await userEvent.click(screen.getByRole('combobox', { name: 'Estado' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Sin revisar' }));
    await settle();
    expect(url()).toBe('/admin/informes');

    await harness.navigateByUrl('/admin/informes?estado=todos');
    await settle();
    expect(count()).toBe('14 informes');
    expect(screen.queryByRole('button', { name: 'Ver todos' })).toBeNull();
  });

  it('searches the student, the place and the comment, and shows all of them again', async () => {
    await renderReports();

    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Buscar por alumno, ejercicio o comentario' }),
      'solucion',
    );
    await settle();

    expect(url()).toBe('/admin/informes?buscar=solucion');
    expect(count()).toBe('1 informe de 14');
    expect(students()).toEqual([nameOf(5)]);

    await userEvent.clear(screen.getByRole('searchbox'));
    await settle();
    expect(url()).toBe('/admin/informes');

    await harness.navigateByUrl('/admin/informes?buscar=solucion');
    await settle();
    await userEvent.click(button('Ver todos'));
    await settle();

    expect(url()).toBe('/admin/informes?estado=todos');
    expect(count()).toBe('14 informes');
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
  });

  it('says when all of them are reviewed, with a way to see them', async () => {
    await renderReports('/admin/informes', REPORTS.slice(0, 3));

    expect(count()).toBe('Ningún informe de 3');
    expect(screen.getByRole('heading', { name: 'Ya están todos revisados' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: /informe/ })).toBeNull();

    await userEvent.click(button('Ver todos'));
    await settle();

    expect(count()).toBe('3 informes');
  });

  it('says when none matches the search', async () => {
    await renderReports('/admin/informes?buscar=nadie&estado=todos');

    expect(screen.getByRole('heading', { name: 'Ningún informe coincide' })).toBeTruthy();
    await userEvent.click(button('Ver todos'));
    await settle();
    expect(count()).toBe('14 informes');
  });

  it('says when there is none yet', async () => {
    await renderReports('/admin/informes', []);

    expect(screen.getByRole('heading', { name: 'No hay informes' })).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('says when they do not load, and loads them again', async () => {
    let failing!: { mockRestore(): void };
    await renderReports('/admin/informes', REPORTS, (admin) => {
      failing = vi.spyOn(admin, 'listTutorReports').mockRejectedValue(new DataError('unavailable'));
    });
    failing.mockRestore();

    await userEvent.click(button('Reintentar'));
    await settle();

    expect(count()).toBe('11 informes de 14');
  });

  it('opens one whole and marks it as reviewed, which takes it from the list', async () => {
    await renderReports();
    const snackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

    await userEvent.click(button(`Ver el informe de ${nameOf(13)}`));
    const closed = await screen.findByRole('dialog');
    await userEvent.click(within(closed).getByRole('button', { name: 'Cerrar' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(snackBar).not.toHaveBeenCalled();

    await userEvent.click(button(`Ver el informe de ${nameOf(13)}`));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: `Informe de ${nameOf(13)}` })).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Marcar como revisado' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await settle();

    expect(snackBar).toHaveBeenCalledWith('Informe marcado como revisado');
    expect(count()).toBe('10 informes de 14');
    expect(students()).not.toContain(nameOf(13));
  });

  it('says nothing on closing one that was already reviewed', async () => {
    await renderReports('/admin/informes?estado=revisados');
    const snackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

    await userEvent.click(button(`Ver el informe de ${nameOf(2)}`));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(snackBar).not.toHaveBeenCalled();
  });
});
