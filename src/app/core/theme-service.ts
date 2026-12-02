import { DOCUMENT, inject, Service, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';

export type ThemePalette = 'green' | 'blue' | 'violet' | 'terracotta';

export const THEME_STORAGE_KEY = 'tutoria.theme-mode';
export const PALETTE_STORAGE_KEY = 'tutoria.theme-palette';

/** The brand palette: no `data-palette` on <html>, as theme.scss gives it by default. */
export const DEFAULT_PALETTE: ThemePalette = 'green';

const THEME_MODES: readonly string[] = ['light', 'dark', 'system'] satisfies ThemeMode[];

/** The three modes as the menus offer them: the user menu of the shells and the login (ThemeMenu). */
export const THEME_OPTIONS: readonly {
  readonly mode: ThemeMode;
  readonly label: string;
  readonly icon: string;
}[] = [
  { mode: 'light', label: $localize`:@@theme.light:Tema claro`, icon: 'light_mode' },
  { mode: 'dark', label: $localize`:@@theme.dark:Tema oscuro`, icon: 'dark_mode' },
  { mode: 'system', label: $localize`:@@theme.system:Tema del sistema`, icon: 'contrast' },
];

/** The colour palettes (7.3), each with its sample (`bg-swatch-*`, src/styles/_palettes.scss). */
export const PALETTE_OPTIONS: readonly {
  readonly palette: ThemePalette;
  readonly label: string;
  readonly swatch: string;
}[] = [
  { palette: 'green', label: $localize`:@@theme.palette.green:Verde`, swatch: 'bg-swatch-green' },
  { palette: 'blue', label: $localize`:@@theme.palette.blue:Azul`, swatch: 'bg-swatch-blue' },
  {
    palette: 'violet',
    label: $localize`:@@theme.palette.violet:Violeta`,
    swatch: 'bg-swatch-violet',
  },
  {
    palette: 'terracotta',
    label: $localize`:@@theme.palette.terracotta:Teja`,
    swatch: 'bg-swatch-terracotta',
  },
];

const PALETTES: readonly string[] = PALETTE_OPTIONS.map((option) => option.palette);

/** `color-scheme` value for each mode: the Material theme uses `light-dark()`, so this switches it. */
const COLOR_SCHEMES: Record<ThemeMode, string> = {
  light: 'light',
  dark: 'dark',
  system: 'light dark',
};

/**
 * Light, dark or system appearance and the colour palette, saved in localStorage for the whole
 * browser and applied to <html> without reloading. The inline script of index.html applies both
 * before the app starts, so the page does not flash in other colours.
 */
@Service()
export class ThemeService {
  private readonly root = inject(DOCUMENT).documentElement;

  private readonly modeState = signal<ThemeMode>(readSavedMode());

  private readonly paletteState = signal<ThemePalette>(readSavedPalette());

  readonly mode = this.modeState.asReadonly();
  readonly palette = this.paletteState.asReadonly();

  constructor() {
    this.apply(this.modeState());
    this.applyPalette(this.paletteState());
  }

  setMode(mode: ThemeMode): void {
    this.modeState.set(mode);
    this.apply(mode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Storage unavailable (blocked or full): the choice still applies until the page is closed.
    }
  }

  setPalette(palette: ThemePalette): void {
    this.paletteState.set(palette);
    this.applyPalette(palette);
    try {
      localStorage.setItem(PALETTE_STORAGE_KEY, palette);
    } catch {
      // Storage unavailable (blocked or full): the choice still applies until the page is closed.
    }
  }

  private apply(mode: ThemeMode): void {
    this.root.style.colorScheme = COLOR_SCHEMES[mode];
  }

  private applyPalette(palette: ThemePalette): void {
    if (palette === DEFAULT_PALETTE) this.root.removeAttribute('data-palette');
    else this.root.setAttribute('data-palette', palette);
  }
}

function readSavedPalette(): ThemePalette {
  try {
    const saved = localStorage.getItem(PALETTE_STORAGE_KEY);
    return isThemePalette(saved) ? saved : DEFAULT_PALETTE;
  } catch {
    return DEFAULT_PALETTE;
  }
}

function isThemePalette(value: string | null): value is ThemePalette {
  return value !== null && PALETTES.includes(value);
}

function readSavedMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeMode(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

function isThemeMode(value: string | null): value is ThemeMode {
  return value !== null && THEME_MODES.includes(value);
}
