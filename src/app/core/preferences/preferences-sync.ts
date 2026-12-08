import { inject, Service } from '@angular/core';

import { AuthStore } from '../../auth/auth-store';
import type { UserPreferences } from '../../data/user-preferences';
import { SETTING_NAMES, SettingsStore } from '../../student/settings/settings-store';
import { APP_PATHS } from '../app-paths';
import { LanguageService } from '../i18n/language-service';
import { forgetLocale, isAppLocale, pickLocale, readSavedLocale, saveLocale } from '../i18n/locale';
import { PageReloader } from '../page-reloader';
import { ThemeService } from '../theme-service';
import { AccountPreferences } from './account-preferences';

/** What the browser had before somebody signed in, to give it back when they sign out. */
export const BROWSER_PREFERENCES_KEY = 'tutoria.browser-preferences';

interface BrowserPreferences {
  /** Null if no language was chosen in the browser: it follows the browser's own. */
  readonly locale: string | null;
  readonly themeMode: string;
  readonly palette: string;
}

/**
 * The preferences of the account win over those of the browser (7.4h2, D-127): when somebody signs
 * in or the session is restored, those of their account are applied, and the page loads again if
 * their language is another; an account without any takes what the browser has. When they sign out,
 * the browser takes back the language and the colours it had, so on a shared computer the next user
 * does not inherit them. The student's settings follow the account by themselves (SettingsStore).
 */
@Service()
export class PreferencesSync {
  private readonly auth = inject(AuthStore);
  private readonly account = inject(AccountPreferences);
  private readonly theme = inject(ThemeService);
  private readonly language = inject(LanguageService);
  private readonly settings = inject(SettingsStore);
  private readonly reloader = inject(PageReloader);

  constructor() {
    this.auth.beforeSignOut(() => this.account.flush());
    this.auth.afterSignOut(() => this.giveBackToBrowser());
  }

  /**
   * After signing in on the login, or changing the first password (7.4i3), which goes on to `url`.
   * Returns true if the page is loading again there, in the language of the account.
   */
  signedIn(url: string): Promise<boolean> {
    this.keepBrowserPreferences();
    return this.adoptAccount(() => this.reloader.open(url));
  }

  /** After restoring the session on start-up; true if the page is loading again. */
  restored(): Promise<boolean> {
    return this.adoptAccount(() => this.reloader.reload());
  }

  private async adoptAccount(reload: () => void): Promise<boolean> {
    // Until the password given by the administration is changed, the server keeps the preferences
    // of the account (D-151): its page calls signedIn() once it is changed
    if (!this.auth.signedIn() || this.auth.mustChangePassword()) return false;
    let saved: UserPreferences | null;
    try {
      saved = await this.account.load();
    } catch {
      // Without an answer, those of the browser until the next visit
      return false;
    }
    if (!saved) {
      this.account.save(this.browserChoices());
      return false;
    }
    this.theme.adopt(saved.themeMode, saved.palette);
    if (!isAppLocale(saved.locale) || saved.locale === this.language.locale) return false;
    saveLocale(saved.locale);
    reload();
    return true;
  }

  /** What the user chose in this browser, for an account that has nothing yet. */
  private browserChoices(): UserPreferences {
    const locale = readSavedLocale();
    let choices: UserPreferences = {
      ...(isAppLocale(locale) && { locale }),
      themeMode: this.theme.mode(),
      palette: this.theme.palette(),
    };
    if (this.auth.role() !== 'student') return choices;
    for (const name of SETTING_NAMES) {
      const value = this.settings.savedValueOf(name);
      if (value !== null) choices = { ...choices, [name]: value };
    }
    return choices;
  }

  private keepBrowserPreferences(): void {
    const kept: BrowserPreferences = {
      locale: readSavedLocale(),
      themeMode: this.theme.mode(),
      palette: this.theme.palette(),
    };
    try {
      localStorage.setItem(BROWSER_PREFERENCES_KEY, JSON.stringify(kept));
    } catch {
      // Storage unavailable: the browser keeps those of the account after signing out
    }
  }

  private giveBackToBrowser(): void {
    const kept = takeBrowserPreferences();
    if (!kept) return;
    this.theme.adopt(kept.themeMode, kept.palette);
    if (isAppLocale(kept.locale)) saveLocale(kept.locale);
    else forgetLocale();
    if (pickLocale(kept.locale, navigator.languages) !== this.language.locale) {
      this.reloader.open(APP_PATHS.login);
    }
  }
}

/** Those kept when signing in, once: null if there are none, as in another tab that took them. */
function takeBrowserPreferences(): BrowserPreferences | null {
  try {
    const saved = localStorage.getItem(BROWSER_PREFERENCES_KEY);
    localStorage.removeItem(BROWSER_PREFERENCES_KEY);
    return saved ? (JSON.parse(saved) as BrowserPreferences) : null;
  } catch {
    return null;
  }
}
