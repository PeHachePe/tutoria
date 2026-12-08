import { inject, Service } from '@angular/core';

import { normalizeEmail } from '../admin/user-rules';
import { AuthService, Credentials } from '../auth-service';
import { DataError } from '../data-error';
import type { GuideState } from '../guide-state';
import type { AppUser } from '../user';
import type { UserPreferences } from '../user-preferences';
import { MOCK_PASSWORD } from './fixtures/users';
import { findRow, now } from './mock-access';
import { MOCK_SESSION_STORAGE_KEY, MockDb } from './mock-db';
import { MockNetwork } from './mock-network';

/**
 * Sign-in against the mock users: those of the seed, with the same test password, and those the
 * administration created or reset, with theirs. The dev toolbar switches user.
 */
@Service({ autoProvided: false })
export class MockAuthService extends AuthService {
  private readonly db = inject(MockDb);
  private readonly network = inject(MockNetwork);

  signIn({ email, password }: Credentials): Promise<AppUser> {
    return this.network.request(() => {
      const tables = this.db.tables();
      const normalized = normalizeEmail(email);
      const user = tables.users.find((candidate) => candidate.email === normalized);
      // As Supabase Auth: a disabled account is told before checking the password
      if (user?.status === 'disabled') throw new DataError('forbidden');
      if (!user || password !== (tables.passwords[user.id] ?? MOCK_PASSWORD)) {
        throw new DataError('unauthorized');
      }
      this.db.setSession(user.id);
      return user;
    });
  }

  signOut(): Promise<void> {
    return this.network.request(() => this.db.setSession(null));
  }

  currentUser(): Promise<AppUser | null> {
    return this.network.request(() => this.db.currentUser());
  }

  /** Another tab changed the saved session: this one takes it, as Supabase Auth does. */
  watchSession(listener: (userId: string | null) => void): () => void {
    const onStorage = ({ key, newValue }: StorageEvent) => {
      if (key !== MOCK_SESSION_STORAGE_KEY) return;
      this.db.setSession(newValue);
      listener(newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }

  markPrivacyNoticeSeen(): Promise<AppUser> {
    return this.network.request(() => {
      const { id } = this.db.requireUser();
      const seenAt = now();
      this.db.update('users', (rows) =>
        rows.map((row) =>
          row.id === id ? { ...row, privacyNoticeSeenAt: seenAt, updatedAt: seenAt } : row,
        ),
      );
      return findRow(this.db.tables().users, id);
    });
  }

  dataDeletionRequest(): Promise<string | null> {
    return this.network.request(() => {
      const { id } = this.db.requireUser();
      return this.db.tables().dataDeletionRequests[id] ?? null;
    });
  }

  /** As `request_data_deletion`: once, and only for an active student. */
  requestDataDeletion(): Promise<string> {
    return this.network.request(() => {
      const { id, role } = this.db.requireUser();
      if (role !== 'student') throw new DataError('forbidden');
      const requestedAt = this.db.tables().dataDeletionRequests[id] ?? now();
      this.db.update('dataDeletionRequests', (requests) => ({ ...requests, [id]: requestedAt }));
      return requestedAt;
    });
  }

  guideState(): Promise<GuideState> {
    return this.network.request(() => {
      const { id } = this.db.requireUser();
      return this.db.tables().guideStates[id] ?? {};
    });
  }

  saveGuideState(state: GuideState): Promise<void> {
    return this.network.request(() => {
      const { id } = this.db.requireUser();
      this.db.update('guideStates', (states) => ({ ...states, [id]: state }));
    });
  }

  preferences(): Promise<UserPreferences | null> {
    return this.network.request(() => {
      const { id } = this.db.requireUser();
      return this.db.tables().preferences[id] ?? null;
    });
  }

  savePreferences(preferences: UserPreferences): Promise<void> {
    return this.network.request(() => {
      const { id } = this.db.requireUser();
      this.db.update('preferences', (saved) => ({ ...saved, [id]: preferences }));
    });
  }

  /**
   * As Supabase Auth: the current one first, and a new one that is not the same. Also before the
   * first change the administration asks for, which it clears, as the trigger `password_changed`.
   */
  changePassword(current: string, next: string): Promise<void> {
    return this.network.request(() => {
      const { id } = this.db.requireSession();
      if (current !== (this.db.tables().passwords[id] ?? MOCK_PASSWORD)) {
        throw new DataError('unauthorized');
      }
      if (next === current) throw new DataError('invalid');
      this.db.update('passwords', (passwords) => ({ ...passwords, [id]: next }));
      this.db.update('users', (rows) =>
        rows.map((row) =>
          row.id === id && row.mustChangePassword ? { ...row, mustChangePassword: false } : row,
        ),
      );
    });
  }
}
