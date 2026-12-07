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
import { ADMIN_ID } from '../../data/mock/fixtures/users';
import { MockAdminService } from '../../data/mock/mock-admin-service';
import { MockDb } from '../../data/mock/mock-db';
import { MockNetwork } from '../../data/mock/mock-network';
import { SubjectsPage } from './subjects-page';

describe('SubjectsPage', () => {
  let harness: RouterTestingHarness;

  async function renderSubjects(
    url = '/admin/asignaturas',
    prepare: (admin: MockAdminService) => void = () => undefined,
  ) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [{ path: 'admin/asignaturas', component: SubjectsPage }],
          withComponentInputBinding(),
        ),
        provideLocalizedPaginator(),
        provideSessionOf('admin', { id: ADMIN_ID }),
        MockAdminService,
        { provide: AdminService, useExisting: MockAdminService },
      ],
    });
    TestBed.inject(MockNetwork).setLatency({ min: 0, max: 0 });
    TestBed.inject(MockDb).setSession(ADMIN_ID);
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
    return screen.getByRole('list', { name: /asignatura/ });
  }

  /** The names of the page, in their order, as their «Editar» buttons say them. */
  function names(): string[] {
    return within(list())
      .getAllByRole('button', { name: /^Editar / })
      .map((edit) => edit.getAttribute('aria-label')!.replace('Editar ', ''));
  }

  /** The line over the list, which also names it. */
  function count(): string {
    return document.getElementById('subjects-count')!.textContent!.replace(/\s+/g, ' ').trim();
  }

  function url(): string {
    return TestBed.inject(Router).url;
  }

  afterEach(() => localStorage.clear());

  it('shows the subjects of the seed by name, ten a page, the page in the URL', async () => {
    await renderSubjects();

    expect(screen.getByRole('heading', { level: 1, name: 'Asignaturas' })).toBeTruthy();
    expect(count()).toBe('21 asignaturas');
    expect(names()).toHaveLength(10);
    expect(names().slice(0, 2)).toEqual(['Acceso a datos', 'Bases de datos']);
    expect(names()).toEqual([...names()].sort((a, b) => a.localeCompare(b, 'es')));
    expect(within(list()).getAllByText('En español, inglés, catalán')).toHaveLength(10);

    await userEvent.click(button('Página siguiente'));
    await settle();

    expect(url()).toBe('/admin/asignaturas?pagina=2');
    expect(names()).toHaveLength(10);
    expect(names()).not.toContain('Acceso a datos');
    // The focus goes back to the list, so the next Tab goes through the new rows
    expect(document.activeElement).toBe(list());

    await userEvent.click(button('Primera página'));
    await settle();
    expect(url()).toBe('/admin/asignaturas');
  });

  it('opens on the page of the URL, or the last one past the end', async () => {
    await renderSubjects('/admin/asignaturas?pagina=9');

    expect(names()).toHaveLength(1);
  });

  it('searches the names in any language, from the first page, and clears the search', async () => {
    await renderSubjects('/admin/asignaturas?pagina=2');

    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Buscar por nombre, en cualquier idioma' }),
      'web',
    );
    await settle();

    expect(url()).toBe('/admin/asignaturas?buscar=web');
    expect(count()).toBe('4 asignaturas de 21');
    expect(screen.queryByRole('button', { name: 'Página siguiente' })).toBeNull();

    await userEvent.click(button('Quitar la búsqueda'));
    await settle();

    expect(url()).toBe('/admin/asignaturas');
    expect(count()).toBe('21 asignaturas');
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));

    // Only blanks search nothing, and leave no trace in the URL
    await userEvent.type(screen.getByRole('searchbox'), '   ');
    await settle();
    expect(url()).toBe('/admin/asignaturas');
  });

  it('says when none matches, with a way back to all of them', async () => {
    await renderSubjects('/admin/asignaturas?buscar=astronomia');

    expect(count()).toBe('Ninguna asignatura de 21');
    expect(screen.getByRole('heading', { name: 'Ninguna asignatura coincide' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: /asignatura/ })).toBeNull();

    await userEvent.click(button('Quitar la búsqueda'));
    await settle();

    expect(count()).toBe('21 asignaturas');
  });

  it('invites to create the first one when there is none', async () => {
    await renderSubjects('/admin/asignaturas', (admin) =>
      vi.spyOn(admin, 'listSubjects').mockResolvedValueOnce([]),
    );

    expect(screen.getByRole('heading', { name: 'Aún no hay asignaturas' })).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(button('Nueva asignatura').disabled).toBe(false);
  });

  it('says when they do not load, and marks the language of a name after the retry', async () => {
    const english = { id: 'db', name: 'Databases', sourceLocale: 'en' as const, translations: {} };
    await renderSubjects('/admin/asignaturas', (admin) =>
      vi
        .spyOn(admin, 'listSubjects')
        .mockRejectedValueOnce(new DataError('unavailable'))
        .mockResolvedValueOnce([english]),
    );

    expect(button('Nueva asignatura').disabled).toBe(true);
    await userEvent.click(button('Reintentar'));
    await settle();

    expect(screen.getByText('Databases').getAttribute('lang')).toBe('en');
    expect(screen.getByText('En inglés')).toBeTruthy();
    expect(count()).toBe('1 asignatura');
  });

  it('creates a subject and edits another, each kept in the list', async () => {
    await renderSubjects();
    const snackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

    await userEvent.click(button('Nueva asignatura'));
    const cancelled = await screen.findByRole('dialog');
    await userEvent.click(within(cancelled).getByRole('button', { name: 'Cancelar' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(snackBar).not.toHaveBeenCalled();

    await userEvent.click(button('Nueva asignatura'));
    const dialog = await screen.findByRole('dialog');
    await vi.waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Nombre' }),
      'Física aplicada',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Crear la asignatura' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(snackBar).toHaveBeenCalledWith('Asignatura creada');
    expect(count()).toBe('22 asignaturas');

    await harness.navigateByUrl('/admin/asignaturas?buscar=programacion basica');
    await settle();
    await userEvent.click(button('Editar Programación básica'));
    const untouched = await screen.findByRole('dialog');
    await userEvent.click(within(untouched).getByRole('button', { name: 'Cancelar' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(snackBar).toHaveBeenCalledTimes(1);

    await userEvent.click(button('Editar Programación básica'));
    const editing = await screen.findByRole('dialog');
    await vi.waitFor(() => expect(editing.contains(document.activeElement)).toBe(true));
    await userEvent.type(within(editing).getByRole('textbox', { name: 'Nombre' }), ' I');
    await userEvent.click(within(editing).getByRole('button', { name: 'Guardar' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(names()).toEqual(['Programación básica I']);
    expect(snackBar).toHaveBeenCalledWith('Asignatura guardada');
    expect(count()).toBe('1 asignatura de 22');
  });
});
