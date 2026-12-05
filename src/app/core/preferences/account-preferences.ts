import { computed, inject, Injector, Service, signal } from '@angular/core';

import { AuthStore } from '../../auth/auth-store';
import { AuthService } from '../../data/auth-service';
import type { UserPreferences } from '../../data/user-preferences';

interface SavedPreferences {
  readonly userId: string;
  readonly preferences: UserPreferences;
}

/**
 * The preferences of the signed-in user as their account keeps them (7.4h2, D-127). ThemeService,
 * LanguageService and SettingsStore save each change here as well as in the browser, and
 * PreferencesSync reads them when somebody signs in. The session is looked up only when needed: the
 * theme and the language also serve the login and the pages without one.
 */
@Service()
export class AccountPreferences {
  private readonly injector = inject(Injector);
  private readonly savedState = signal<SavedPreferences | null>(null);
  /** One write after another, so the last change is the one that stays. */
  private writing = Promise.resolve();

  /** Those of the signed-in user once read or changed; null before, or without a user. */
  readonly saved = computed(() => {
    const saved = this.savedState();
    return saved && saved.userId === this.userId() ? saved.preferences : null;
  });

  /** Reads those of the signed-in user; null if they never saved any, or without a user. */
  async load(): Promise<UserPreferences | null> {
    const userId = this.userId();
    if (!userId) return null;
    const preferences = await this.injector.get(AuthService).preferences();
    if (preferences && this.userId() === userId) this.savedState.set({ userId, preferences });
    return preferences;
  }

  /**
   * Adds the change to those of the account and saves them whole. Without a user, nothing: the
   * browser keeps it. A failure loses only this write: the next change saves everything again.
   */
  save(change: UserPreferences): void {
    const userId = this.userId();
    if (!userId) return;
    const preferences = { ...this.saved(), ...change };
    this.savedState.set({ userId, preferences });
    const auth = this.injector.get(AuthService);
    this.writing = this.writing
      .then(() => auth.savePreferences(preferences))
      .catch(() => undefined);
  }

  /** Waits for the writes in progress, before the session ends. */
  flush(): Promise<void> {
    return this.writing;
  }

  private userId(): string | undefined {
    return this.injector.get(AuthStore).userId();
  }
}
