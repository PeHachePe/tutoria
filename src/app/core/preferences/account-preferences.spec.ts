import { TestBed } from '@angular/core/testing';

import { FakeAuthService, provideSessionOf, restoreSession } from '../../auth/auth-testing';
import { AuthStore } from '../../auth/auth-store';
import { AuthService } from '../../data/auth-service';
import { AccountPreferences } from './account-preferences';

describe('AccountPreferences', () => {
  let auth: FakeAuthService;

  async function create(role: 'student' | null = 'student'): Promise<AccountPreferences> {
    TestBed.configureTestingModule({ providers: [provideSessionOf(role)] });
    auth = TestBed.inject(AuthService) as FakeAuthService;
    await restoreSession();
    return TestBed.inject(AccountPreferences);
  }

  it('has nothing before reading the account', async () => {
    const account = await create();

    expect(account.saved()).toBeNull();
  });

  it('reads those of the signed-in user', async () => {
    const account = await create();
    auth.preferences.mockResolvedValue({ themeMode: 'dark' });

    await expect(account.load()).resolves.toEqual({ themeMode: 'dark' });
    expect(account.saved()).toEqual({ themeMode: 'dark' });
  });

  it('keeps nothing from an account that has none', async () => {
    const account = await create();

    await expect(account.load()).resolves.toBeNull();
    expect(account.saved()).toBeNull();
  });

  it('reads nothing without a user', async () => {
    const account = await create(null);

    await expect(account.load()).resolves.toBeNull();
    expect(auth.preferences).not.toHaveBeenCalled();
  });

  it('forgets what it read if the user changed meanwhile', async () => {
    const account = await create();
    let answer!: (preferences: { themeMode: string }) => void;
    auth.preferences.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    const loading = account.load();
    await TestBed.inject(AuthStore).signOut();
    answer({ themeMode: 'dark' });
    await loading;

    expect(account.saved()).toBeNull();
  });

  it('adds each change to those read and saves them whole, one write after another', async () => {
    const account = await create();
    auth.preferences.mockResolvedValue({ themeMode: 'dark' });
    await account.load();

    account.save({ palette: 'blue' });
    account.save({ voice: true });
    await account.flush();

    expect(account.saved()).toEqual({ themeMode: 'dark', palette: 'blue', voice: true });
    expect(auth.savePreferences.mock.calls).toEqual([
      [{ themeMode: 'dark', palette: 'blue' }],
      [{ themeMode: 'dark', palette: 'blue', voice: true }],
    ]);
  });

  it('goes on saving after a write fails', async () => {
    const account = await create();
    auth.savePreferences.mockRejectedValueOnce(new Error('offline'));

    account.save({ palette: 'blue' });
    account.save({ voice: true });
    await account.flush();

    expect(auth.savePreferences).toHaveBeenLastCalledWith({ palette: 'blue', voice: true });
  });

  it('saves nothing without a user: the browser keeps it', async () => {
    const account = await create(null);

    account.save({ palette: 'blue' });
    await account.flush();

    expect(account.saved()).toBeNull();
    expect(auth.savePreferences).not.toHaveBeenCalled();
  });

  it('has nothing of another user once they sign out', async () => {
    const account = await create();
    account.save({ palette: 'blue' });
    await account.flush();

    await TestBed.inject(AuthStore).signOut();

    expect(account.saved()).toBeNull();
  });
});
