import { inject, LOCALE_ID, Service } from '@angular/core';

import { AppLocale, isAppLocale, saveLocale, SOURCE_LOCALE } from './locale';
import { PageReloader } from '../page-reloader';
import { AccountPreferences } from '../preferences/account-preferences';

/**
 * Language of the interface for the language menus. The translations are loaded before the app
 * starts (main.ts, D-023), so a change saves the choice, in the browser and in the account of the
 * signed-in user (7.4h2, D-127), and loads the page again in it once the account has it.
 */
@Service()
export class LanguageService {
  private readonly reloader = inject(PageReloader);
  private readonly account = inject(AccountPreferences);

  /** The language the page was loaded in: it does not change while the page is open. */
  readonly locale: AppLocale = toAppLocale(inject(LOCALE_ID));

  async setLocale(locale: AppLocale): Promise<void> {
    if (locale === this.locale) {
      return;
    }
    saveLocale(locale);
    this.account.save({ locale });
    await this.account.flush();
    this.reloader.reload();
  }
}

function toAppLocale(localeId: string): AppLocale {
  return isAppLocale(localeId) ? localeId : SOURCE_LOCALE;
}
