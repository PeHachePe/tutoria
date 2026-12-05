import type { GuideState } from './guide-state';
import type { AppUser } from './user';
import type { UserPreferences } from './user-preferences';

export interface Credentials {
  readonly email: string;
  readonly password: string;
}

/**
 * Sign-in and the current session. Abstract class without a decorator: it is the injection token,
 * and each environment provides its mock or Supabase version (4.2, D-005).
 */
export abstract class AuthService {
  /**
   * Throws `DataError('unauthorized')` if the credentials are wrong and `DataError('forbidden')` if
   * the account is disabled, whatever the password, as Supabase Auth does.
   */
  abstract signIn(credentials: Credentials): Promise<AppUser>;

  abstract signOut(): Promise<void>;

  /** User of the restored session, or null if nobody is signed in. */
  abstract currentUser(): Promise<AppUser | null>;

  /**
   * Calls `listener` with the id of the signed-in user, or null, each time the session changes
   * outside this page: in another tab, or because it expired and could not be renewed. It may also
   * call it with the same user (a renewed token). Returns the function that stops watching.
   */
  abstract watchSession(listener: (userId: string | null) => void): () => void;

  /** Records that the signed-in user saw the notice on the registered data (RF-07). */
  abstract markPrivacyNoticeSeen(): Promise<AppUser>;

  /**
   * When the signed-in student asked for the deletion of their data (7.4e), as an ISO date, or null
   * if they have not.
   */
  abstract dataDeletionRequest(): Promise<string | null>;

  /**
   * Asks for it, as a notice to the administration, and answers when: the first date if it was
   * asked already. Only for students: `DataError('forbidden')` for anybody else.
   */
  abstract requestDataDeletion(): Promise<string>;

  /** What the signed-in user saw and did of the guided help (2.12); empty before they save any. */
  abstract guideState(): Promise<GuideState>;

  /** Saves it whole for the signed-in user. */
  abstract saveGuideState(state: GuideState): Promise<void>;

  /**
   * The preferences the signed-in user keeps in their account (7.4h2, D-127), or null if they have
   * never saved any.
   */
  abstract preferences(): Promise<UserPreferences | null>;

  /** Saves them whole for the signed-in user. */
  abstract savePreferences(preferences: UserPreferences): Promise<void>;

  /**
   * Changes the password of the signed-in user, who gives the current one (7.4h2, D-128). Throws
   * `DataError('unauthorized')` if the current one is wrong and `DataError('invalid')` if the new one
   * is rejected (the same as the current one, or too long for Auth).
   */
  abstract changePassword(current: string, next: string): Promise<void>;
}
