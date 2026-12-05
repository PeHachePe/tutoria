import { inject, Service } from '@angular/core';

import { AuthService, Credentials } from '../auth-service';
import { DataError } from '../data-error';
import type { GuideState } from '../guide-state';
import type { AppUser } from '../user';
import type { UserPreferences } from '../user-preferences';
import type { Json } from './database.types';
import { SUPABASE_CLIENT } from './supabase-client';
import { check, toDataError, unwrap } from './supabase-error';
import { toAppUser, toIso } from './supabase-rows';

/**
 * Supabase Auth with email and password. The session lives in the client, which renews its token
 * and tells the other tabs; the profile and the role come from `app_user`, never from the metadata
 * of the account, which its owner can edit (2.1).
 */
@Service({ autoProvided: false })
export class SupabaseAuthService extends AuthService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  async signIn({ email, password }: Credentials): Promise<AppUser> {
    const { data, error } = await this.supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw toDataError(error);
    const user = await this.profileOf(data.user.id);
    // Auth already blocks the disabled accounts (seed.sql); this covers one disabled meanwhile
    if (user.status !== 'active') {
      await this.signOut();
      throw new DataError('forbidden', 'The account is disabled');
    }
    return user;
  }

  /** Only this device: the student's other devices keep their session. */
  async signOut(): Promise<void> {
    const { error } = await this.supabase.auth.signOut({ scope: 'local' });
    if (error) throw toDataError(error);
  }

  async currentUser(): Promise<AppUser | null> {
    const userId = await this.sessionUserId();
    if (!userId) return null;
    const user = await this.profileOf(userId);
    return user.status === 'active' ? user : null;
  }

  watchSession(listener: (userId: string | null) => void): () => void {
    const { data } = this.supabase.auth.onAuthStateChange((_event, session) => {
      // Calling the client from inside its own callback can lock it: the listener runs right after
      setTimeout(() => listener(session?.user.id ?? null));
    });
    return () => data.subscription.unsubscribe();
  }

  async markPrivacyNoticeSeen(): Promise<AppUser> {
    const userId = await this.requireSessionUserId();
    // The only column of app_user its owner may change (2.1)
    const row = unwrap(
      await this.supabase
        .from('app_user')
        .update({ privacy_notice_seen_at: new Date().toISOString() })
        .eq('id', userId)
        .select()
        .single(),
    );
    return toAppUser(row);
  }

  async dataDeletionRequest(): Promise<string | null> {
    const userId = await this.requireSessionUserId();
    const row = unwrap(
      await this.supabase
        .from('data_deletion_request')
        .select('requested_at')
        .eq('user_id', userId)
        .maybeSingle(),
    );
    return row === null ? null : toIso(row.requested_at);
  }

  async requestDataDeletion(): Promise<string> {
    await this.requireSessionUserId();
    // The function answers null to anybody but an active student
    const requestedAt = unwrap(await this.supabase.rpc('request_data_deletion'));
    if (requestedAt === null) throw new DataError('forbidden');
    return toIso(requestedAt);
  }

  async guideState(): Promise<GuideState> {
    const userId = await this.requireSessionUserId();
    const row = unwrap(
      await this.supabase
        .from('user_guide_state')
        .select('state')
        .eq('user_id', userId)
        .maybeSingle(),
    );
    // The checks of the table give it this shape; without the row, nothing seen yet
    return row === null ? {} : (row.state as unknown as GuideState);
  }

  async saveGuideState(state: GuideState): Promise<void> {
    const userId = await this.requireSessionUserId();
    check(
      await this.supabase
        .from('user_guide_state')
        .upsert(
          { user_id: userId, state: state as unknown as NonNullable<Json> },
          { onConflict: 'user_id' },
        ),
    );
  }

  async preferences(): Promise<UserPreferences | null> {
    const userId = await this.requireSessionUserId();
    const row = unwrap(
      await this.supabase
        .from('user_preferences')
        .select('preferences')
        .eq('user_id', userId)
        .maybeSingle(),
    );
    // The checks of the table give it this shape
    return row === null ? null : (row.preferences as unknown as UserPreferences);
  }

  async savePreferences(preferences: UserPreferences): Promise<void> {
    const userId = await this.requireSessionUserId();
    check(
      await this.supabase
        .from('user_preferences')
        .upsert(
          { user_id: userId, preferences: preferences as unknown as NonNullable<Json> },
          { onConflict: 'user_id' },
        ),
    );
  }

  /**
   * Auth changes the password of the session without asking for the current one, so it is checked
   * first by signing in again with it (D-128): the same user, so the session only gets new tokens.
   */
  async changePassword(current: string, next: string): Promise<void> {
    const { data, error } = await this.supabase.auth.getSession();
    if (error) throw toDataError(error);
    const email = data.session?.user.email;
    if (!email) throw new DataError('unauthorized');
    const signIn = await this.supabase.auth.signInWithPassword({ email, password: current });
    if (signIn.error) throw toDataError(signIn.error);
    const update = await this.supabase.auth.updateUser({ password: next });
    if (update.error) throw toDataError(update.error);
  }

  private async requireSessionUserId(): Promise<string> {
    const userId = await this.sessionUserId();
    if (!userId) throw new DataError('unauthorized');
    return userId;
  }

  /** The user of the saved session, renewed first if it expired; undefined without one. */
  private async sessionUserId(): Promise<string | undefined> {
    const { data, error } = await this.supabase.auth.getSession();
    if (error) throw toDataError(error);
    return data.session?.user.id;
  }

  private async profileOf(userId: string): Promise<AppUser> {
    const row = unwrap(await this.supabase.from('app_user').select().eq('id', userId).single());
    return toAppUser(row);
  }
}
