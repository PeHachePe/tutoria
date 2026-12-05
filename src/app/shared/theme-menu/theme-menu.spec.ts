import { TestBed } from '@angular/core/testing';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { provideSessionOf } from '../../auth/auth-testing';
import { ThemeService } from '../../core/theme-service';
import { ThemeMenu } from './theme-menu';

describe('ThemeMenu', () => {
  async function renderMenu() {
    localStorage.clear();
    // As on the login: nobody signed in, so the choice stays in the browser
    await render(ThemeMenu, { providers: [provideSessionOf(null)] });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Cambiar el tema' }));
    return user;
  }

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-palette');
  });

  it('marks the current mode', async () => {
    await renderMenu();

    expect(screen.getByRole('menuitemradio', { name: /Tema del sistema/ }).ariaChecked).toBe(
      'true',
    );
    expect(screen.getByRole('menuitemradio', { name: /Tema oscuro/ }).ariaChecked).toBe('false');
    // Each option keeps its icon; the current one also has a check at the end
    expect(screen.getByRole('menuitemradio', { name: /Tema del sistema/ }).textContent).toMatch(
      /contrast.*check/,
    );
    expect(screen.getByRole('menuitemradio', { name: /Tema oscuro/ }).textContent).not.toContain(
      'check',
    );
  });

  it('changes the mode and shows its icon on the button', async () => {
    const user = await renderMenu();

    await user.click(screen.getByRole('menuitemradio', { name: /Tema oscuro/ }));

    expect(TestBed.inject(ThemeService).mode()).toBe('dark');
    expect(screen.getByRole('button', { name: 'Cambiar el tema' }).textContent).toContain(
      'dark_mode',
    );
  });

  it('groups the modes and the palettes, and changes the palette (7.3)', async () => {
    const user = await renderMenu();

    expect(screen.getByRole('group', { name: 'Modo' })).toBeTruthy();
    const palettes = screen.getByRole('group', { name: 'Color' });
    expect(
      within(palettes)
        .getAllByRole('menuitemradio')
        .map((item) => item.textContent?.replace('check', '').trim()),
    ).toEqual(['Verde', 'Azul', 'Violeta', 'Teja']);
    expect(screen.getByRole('menuitemradio', { name: /Verde/ }).ariaChecked).toBe('true');

    await user.click(screen.getByRole('menuitemradio', { name: /Teja/ }));

    expect(TestBed.inject(ThemeService).palette()).toBe('terracotta');
    expect(document.documentElement.dataset['palette']).toBe('terracotta');
  });
});
