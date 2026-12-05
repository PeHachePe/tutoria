import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { LOCALE_STORAGE_KEY } from './locale';
import { LanguageService } from './language-service';
import { PageReloader } from '../page-reloader';
import { AccountPreferences } from '../preferences/account-preferences';

describe('LanguageService', () => {
  const reload = vi.fn();
  const account = { save: vi.fn(), flush: vi.fn(() => Promise.resolve()) };

  function create(localeId?: string): LanguageService {
    TestBed.configureTestingModule({
      providers: [
        { provide: PageReloader, useValue: { reload } },
        { provide: AccountPreferences, useValue: account },
        ...(localeId ? [{ provide: LOCALE_ID, useValue: localeId }] : []),
      ],
    });
    return TestBed.inject(LanguageService);
  }

  afterEach(() => {
    reload.mockReset();
    account.save.mockReset();
    localStorage.clear();
  });

  it('starts in the source language, which the build sets as LOCALE_ID', () => {
    expect(create().locale).toBe('es');
  });

  it('reports the language the page was loaded in', () => {
    expect(create('ca').locale).toBe('ca');
  });

  it('treats a LOCALE_ID that is not one of the languages as the source language', () => {
    expect(create('fr').locale).toBe('es');
  });

  it('saves the new language, also in the account, and reloads the page in it once saved', async () => {
    const language = create();

    await language.setLocale('en');

    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(account.save).toHaveBeenCalledWith({ locale: 'en' });
    expect(account.flush).toHaveBeenCalled();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does nothing when the language is already the current one', async () => {
    await create('en').setLocale('en');

    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
    expect(account.save).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
