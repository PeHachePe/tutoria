import { Component, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { render, screen, waitFor } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { PageReloader } from '../../core/page-reloader';
import { AuthService } from '../../data/auth-service';
import { DataError } from '../../data/data-error';
import { AuthStore } from '../auth-store';
import { FakeAuthService, provideSessionOf, restoreSession, userWith } from '../auth-testing';
import { PasswordChangePage } from './password-change-page';

@Component({ template: '<h1>Destino</h1>' })
class Target {}

const GIVEN = { ...userWith('student'), mustChangePassword: true };

describe('PasswordChangePage', () => {
  let auth: FakeAuthService;
  let open: ReturnType<typeof vi.spyOn>;

  async function renderPage(options: { redirect?: string; providers?: Provider[] } = {}) {
    const { fixture } = await render(PasswordChangePage, {
      inputs: options.redirect === undefined ? {} : { redirect: options.redirect },
      providers: [
        provideSessionOf('student', { mustChangePassword: true }),
        provideRouter([{ path: '**', component: Target }]),
        ...(options.providers ?? []),
      ],
    });
    auth = TestBed.inject(AuthService) as FakeAuthService;
    // As the app, which restores the session before the first navigation
    await restoreSession();
    await fixture.whenStable();
    open = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    return userEvent.setup();
  }

  const given = () => screen.getByLabelText(/^Contraseña que te dio el centro/);
  const next = () => screen.getByLabelText(/^Contraseña nueva/);
  const repeated = () => screen.getByLabelText(/^Repite la contraseña nueva/);
  const submit = () => screen.getByRole('button', { name: /^(Guardar y entrar|Guardando…)$/ });
  const currentUrl = () => TestBed.inject(Router).url;

  async function fillIn(
    user: ReturnType<typeof userEvent.setup>,
    current: string,
    password: string,
  ) {
    await user.type(given(), current);
    await user.type(next(), password);
    await user.type(repeated(), password);
  }

  it('says why, with whose account, and names the current one as the one the school gave', async () => {
    await renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Elige tu contraseña' })).toBeTruthy();
    expect(screen.getByText(/solo sirve para entrar la primera vez/)).toBeTruthy();
    expect(screen.getByText(`Entras como ${GIVEN.name} (${GIVEN.email}).`)).toBeTruthy();
    expect((given() as HTMLInputElement).autocomplete).toBe('current-password');
    expect((next() as HTMLInputElement).autocomplete).toBe('new-password');
  });

  it('tells the password managers whose account it is, out of sight', async () => {
    await renderPage();

    const username = document.querySelector('input[autocomplete="username"]') as HTMLInputElement;
    expect(username.value).toBe(GIVEN.email);
    expect(username.hidden).toBe(true);
  });

  it('changes it and goes on to the page asked for, without asking again', async () => {
    const user = await renderPage({ redirect: '/alumno/ajustes' });

    await fillIn(user, 'tutoria', 'mi-clave-nueva');
    await user.click(submit());

    await waitFor(() => expect(currentUrl()).toBe('/alumno/ajustes'));
    expect(auth.changePassword).toHaveBeenCalledWith('tutoria', 'mi-clave-nueva');
    expect(TestBed.inject(AuthStore).mustChangePassword()).toBe(false);
    expect(open).toHaveBeenCalledWith('Contraseña cambiada');
  });

  it('goes on to the home of the role without a page asked for, or with one outside the app', async () => {
    const user = await renderPage({ redirect: '//evil.example' });

    await fillIn(user, 'tutoria', 'mi-clave-nueva');
    await user.click(submit());

    await waitFor(() => expect(currentUrl()).toBe('/'));
  });

  it('opens the page in the language of the account, now that it may read it', async () => {
    const reloader = { open: vi.fn(), reload: vi.fn() };
    const user = await renderPage({
      redirect: '/alumno',
      providers: [{ provide: PageReloader, useValue: reloader }],
    });
    auth.preferences.mockResolvedValue({ locale: 'ca' });

    await fillIn(user, 'tutoria', 'mi-clave-nueva');
    await user.click(submit());

    await waitFor(() => expect(reloader.open).toHaveBeenCalledWith('/alumno'));
    expect(currentUrl()).not.toBe('/alumno');
    localStorage.clear();
  });

  it('says what is missing and focuses the first field, without sending', async () => {
    const user = await renderPage();

    await user.click(submit());

    expect(screen.getByText('Escribe tu contraseña actual')).toBeTruthy();
    expect(document.activeElement).toBe(given());
    expect(auth.changePassword).not.toHaveBeenCalled();
  });

  it('stays and says why when the server does not change it', async () => {
    const user = await renderPage();
    auth.changePassword.mockRejectedValue(new DataError('unauthorized'));

    await fillIn(user, 'otra', 'mi-clave-nueva');
    await user.click(submit());

    expect((await screen.findByRole('alert')).textContent).toContain(
      'La contraseña actual no es correcta.',
    );
    expect(TestBed.inject(AuthStore).mustChangePassword()).toBe(true);
    expect(open).not.toHaveBeenCalled();
  });

  it('says "Guardando…" and lets nothing else be pressed while the server answers', async () => {
    const user = await renderPage();
    auth.changePassword.mockReturnValue(new Promise(() => undefined));

    await fillIn(user, 'tutoria', 'mi-clave-nueva');
    await user.click(submit());

    expect((submit() as HTMLButtonElement).disabled).toBe(true);
    expect(submit().textContent?.trim()).toBe('Guardando…');
    expect(
      (screen.getByRole('button', { name: 'Cerrar sesión' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('signs out and goes to the login, for somebody else or without the password at hand', async () => {
    const user = await renderPage();

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    await waitFor(() => expect(currentUrl()).toBe('/login'));
    expect(auth.signOut).toHaveBeenCalled();
    expect(TestBed.inject(AuthStore).signedIn()).toBe(false);
  });
});
