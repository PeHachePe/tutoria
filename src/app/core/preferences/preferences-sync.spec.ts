import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FakeAuthService, provideSessionOf, restoreSession } from '../../auth/auth-testing';
import { AuthStore } from '../../auth/auth-store';
import { AuthService } from '../../data/auth-service';
import type { AppUser, Role } from '../../data/user';
import { settingKey } from '../../student/settings/settings-store';
import { APP_PATHS } from '../app-paths';
import { LOCALE_STORAGE_KEY } from '../i18n/locale';
import { PageReloader } from '../page-reloader';
import { PALETTE_STORAGE_KEY, THEME_STORAGE_KEY, ThemeService } from '../theme-service';
import { BROWSER_PREFERENCES_KEY, PreferencesSync } from './preferences-sync';

describe('PreferencesSync', () => {
  const reloader = { reload: vi.fn(), open: vi.fn() };
  let auth: FakeAuthService;

  /** The page is in Spanish, the language of the build in the tests. */
  async function create(
    role: Role | null = 'student',
    changes: Partial<AppUser> = {},
  ): Promise<PreferencesSync> {
    TestBed.configureTestingModule({
      providers: [provideSessionOf(role, changes), { provide: PageReloader, useValue: reloader }],
    });
    auth = TestBed.inject(AuthService) as FakeAuthService;
    await restoreSession();
    return TestBed.inject(PreferencesSync);
  }

  const theme = () => TestBed.inject(ThemeService);
  const kept = () => localStorage.getItem(BROWSER_PREFERENCES_KEY);

  afterEach(() => {
    reloader.reload.mockReset();
    reloader.open.mockReset();
    localStorage.clear();
    const root = TestBed.inject(DOCUMENT).documentElement;
    root.style.colorScheme = '';
    root.removeAttribute('data-palette');
  });

  describe('when the session is restored', () => {
    it('does nothing without a user', async () => {
      const sync = await create(null);

      await expect(sync.restored()).resolves.toBe(false);
      expect(auth.preferences).not.toHaveBeenCalled();
    });

    it('leaves them until a password given by the administration is changed (7.4i3)', async () => {
      const sync = await create('student', { mustChangePassword: true });

      await expect(sync.restored()).resolves.toBe(false);
      expect(auth.preferences).not.toHaveBeenCalled();
      expect(auth.savePreferences).not.toHaveBeenCalled();
    });

    it('applies the colours of the account, which win over those of the browser', async () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'light');
      const sync = await create();
      auth.preferences.mockResolvedValue({ themeMode: 'dark', palette: 'violet', locale: 'es' });

      await expect(sync.restored()).resolves.toBe(false);

      expect(theme().mode()).toBe('dark');
      expect(theme().palette()).toBe('violet');
      expect(localStorage.getItem(PALETTE_STORAGE_KEY)).toBe('violet');
      expect(reloader.reload).not.toHaveBeenCalled();
      // Applied, not saved again
      expect(auth.savePreferences).not.toHaveBeenCalled();
    });

    it('loads the page again in the language of the account', async () => {
      const sync = await create();
      auth.preferences.mockResolvedValue({ locale: 'ca' });

      await expect(sync.restored()).resolves.toBe(true);

      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ca');
      expect(reloader.reload).toHaveBeenCalled();
    });

    it('ignores a language the app does not speak', async () => {
      const sync = await create();
      auth.preferences.mockResolvedValue({ locale: 'fr' });

      await expect(sync.restored()).resolves.toBe(false);
      expect(reloader.reload).not.toHaveBeenCalled();
    });

    it('keeps those of the browser when the account does not answer', async () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'light');
      const sync = await create();
      auth.preferences.mockRejectedValue(new Error('offline'));

      await expect(sync.restored()).resolves.toBe(false);
      expect(theme().mode()).toBe('light');
      expect(auth.savePreferences).not.toHaveBeenCalled();
    });

    it('takes to an account without any what the student chose in this browser', async () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
      localStorage.setItem(THEME_STORAGE_KEY, 'dark');
      localStorage.setItem(settingKey('voice', 'student-1'), 'true');
      localStorage.setItem(settingKey('reactions', 'student-1'), 'off');
      const sync = await create();

      await sync.restored();

      expect(auth.savePreferences).toHaveBeenCalledWith({
        locale: 'en',
        themeMode: 'dark',
        palette: 'green',
        voice: true,
        reactions: 'off',
      });
    });

    it('takes only the language and the colours of a teacher, without a language never chosen', async () => {
      const sync = await create('teacher');

      await sync.restored();

      expect(auth.savePreferences).toHaveBeenCalledWith({
        themeMode: 'system',
        palette: 'green',
      });
    });
  });

  describe('when signing in on the login', () => {
    it('keeps those of the browser and goes on to the page in the language of the account', async () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'dark');
      const sync = await create();
      auth.preferences.mockResolvedValue({ locale: 'en', themeMode: 'light' });

      await expect(sync.signedIn('/alumno')).resolves.toBe(true);

      expect(JSON.parse(kept() ?? '')).toEqual({
        locale: null,
        themeMode: 'dark',
        palette: 'green',
      });
      expect(theme().mode()).toBe('light');
      expect(reloader.open).toHaveBeenCalledWith('/alumno');
    });
  });

  describe('when signing out', () => {
    async function signedInWith(browser: object): Promise<void> {
      await create();
      localStorage.setItem(BROWSER_PREFERENCES_KEY, JSON.stringify(browser));
      theme().adopt('light', 'blue');
    }

    it('waits for the last change to reach the account', async () => {
      await create();
      theme().setMode('dark');

      await TestBed.inject(AuthStore).signOut();

      expect(auth.savePreferences).toHaveBeenCalledWith({ themeMode: 'dark' });
      expect(auth.signOut).toHaveBeenCalled();
    });

    it('gives the browser back its colours and its language', async () => {
      await signedInWith({ locale: 'es', themeMode: 'dark', palette: 'green' });

      await TestBed.inject(AuthStore).signOut();

      expect(theme().mode()).toBe('dark');
      expect(theme().palette()).toBe('green');
      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('es');
      expect(kept()).toBeNull();
      expect(reloader.open).not.toHaveBeenCalled();
    });

    it('opens the login in the language of the browser when the account had another', async () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'ca');
      await signedInWith({ locale: null, themeMode: 'system', palette: 'green' });

      await TestBed.inject(AuthStore).signOut();

      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
      // The browser of the tests prefers English
      expect(reloader.open).toHaveBeenCalledWith(APP_PATHS.login);
    });

    it('leaves those of the account without anything kept, as in another tab that took it', async () => {
      await create();
      theme().adopt('light', 'blue');

      await TestBed.inject(AuthStore).signOut();

      expect(theme().palette()).toBe('blue');
      expect(reloader.open).not.toHaveBeenCalled();
    });

    it('leaves them when what was kept cannot be read', async () => {
      await create();
      localStorage.setItem(BROWSER_PREFERENCES_KEY, '{');
      theme().adopt('light', 'blue');

      await TestBed.inject(AuthStore).signOut();

      expect(theme().palette()).toBe('blue');
    });
  });

  describe('without storage', () => {
    it('goes on signing in when the browser cannot keep its own', async () => {
      const sync = await create();
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked');
      });

      await expect(sync.signedIn('/alumno')).resolves.toBe(false);
      vi.restoreAllMocks();
    });
  });
});
