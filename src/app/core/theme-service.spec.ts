import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AccountPreferences } from './preferences/account-preferences';
import { PALETTE_STORAGE_KEY, THEME_STORAGE_KEY, ThemeService } from './theme-service';

describe('ThemeService', () => {
  let root: HTMLElement;
  const account = { save: vi.fn() };

  function create(): ThemeService {
    return TestBed.inject(ThemeService);
  }

  beforeEach(() => {
    account.save.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: AccountPreferences, useValue: account }],
    });
    localStorage.clear();
    root = TestBed.inject(DOCUMENT).documentElement;
    root.style.colorScheme = '';
    root.removeAttribute('data-palette');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    root.style.colorScheme = '';
    root.removeAttribute('data-palette');
  });

  it('follows the system when nothing is saved', () => {
    const theme = create();

    expect(theme.mode()).toBe('system');
    expect(root.style.colorScheme).toBe('light dark');
  });

  it.each([
    ['light', 'light'],
    ['dark', 'dark'],
    ['system', 'light dark'],
  ] as const)('restores the saved %s mode and applies it to <html>', (mode, colorScheme) => {
    localStorage.setItem(THEME_STORAGE_KEY, mode);

    const theme = create();

    expect(theme.mode()).toBe(mode);
    expect(root.style.colorScheme).toBe(colorScheme);
  });

  it('ignores a saved value that is not a mode', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'sepia');

    expect(create().mode()).toBe('system');
  });

  it('changes the mode, applies it and saves it', () => {
    const theme = create();

    theme.setMode('dark');

    expect(theme.mode()).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    theme.setMode('light');

    expect(theme.mode()).toBe('light');
    expect(root.style.colorScheme).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('works without storage: falls back to the system mode and keeps the choice in memory', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    const theme = create();
    expect(theme.mode()).toBe('system');

    theme.setMode('dark');

    expect(theme.mode()).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');

    // The palette too
    expect(theme.palette()).toBe('green');
    theme.setPalette('violet');
    expect(theme.palette()).toBe('violet');
    expect(root.dataset['palette']).toBe('violet');
  });

  describe('palette (7.3)', () => {
    it('keeps the brand green when nothing is saved, without an attribute on <html>', () => {
      expect(create().palette()).toBe('green');
      expect(root.hasAttribute('data-palette')).toBe(false);
    });

    it.each(['blue', 'violet', 'terracotta'] as const)(
      'restores the saved %s palette and applies it to <html>',
      (palette) => {
        localStorage.setItem(PALETTE_STORAGE_KEY, palette);

        expect(create().palette()).toBe(palette);
        expect(root.dataset['palette']).toBe(palette);
      },
    );

    it('ignores a saved value that is not a palette', () => {
      localStorage.setItem(PALETTE_STORAGE_KEY, 'sepia');

      expect(create().palette()).toBe('green');
      expect(root.hasAttribute('data-palette')).toBe(false);
    });

    it('changes the palette, applies it and saves it; green takes the attribute away', () => {
      const theme = create();

      theme.setPalette('terracotta');

      expect(theme.palette()).toBe('terracotta');
      expect(root.dataset['palette']).toBe('terracotta');
      expect(localStorage.getItem(PALETTE_STORAGE_KEY)).toBe('terracotta');

      theme.setPalette('green');

      expect(theme.palette()).toBe('green');
      expect(root.hasAttribute('data-palette')).toBe(false);
      expect(localStorage.getItem(PALETTE_STORAGE_KEY)).toBe('green');
    });

    it('keeps the mode when the palette changes, and the palette when the mode does', () => {
      const theme = create();

      theme.setMode('dark');
      theme.setPalette('blue');
      theme.setMode('light');

      expect(root.style.colorScheme).toBe('light');
      expect(root.dataset['palette']).toBe('blue');
    });
  });

  it('saves each choice in the account of the user too (7.4h2)', () => {
    const theme = create();

    theme.setMode('dark');
    theme.setPalette('blue');

    expect(account.save.mock.calls).toEqual([[{ themeMode: 'dark' }], [{ palette: 'blue' }]]);
  });

  it('adopts those of an account, or of the browser, without saving them in the account', () => {
    const theme = create();

    theme.adopt('dark', 'violet');

    expect(theme.mode()).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
    expect(theme.palette()).toBe('violet');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(localStorage.getItem(PALETTE_STORAGE_KEY)).toBe('violet');
    expect(account.save).not.toHaveBeenCalled();
  });

  it('keeps what it has when an account brings something that is not a mode or a palette', () => {
    const theme = create();

    theme.adopt('sepia', undefined);
    theme.adopt(undefined, 'pink');

    expect(theme.mode()).toBe('system');
    expect(theme.palette()).toBe('green');
  });
});
