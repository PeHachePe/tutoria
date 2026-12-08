/** What of `app_user` says whether an account may use the app. */
export interface AccountState {
  readonly status: string;
  readonly must_change_password: boolean;
}

/**
 * Whether an account may use the app now: it is active and, if the administration gave it its
 * password, its owner already changed it (7.4i3, D-151). The same rule as `current_app_role()` for
 * the Edge Functions, which read with `service_role` and skip the row level security.
 */
export function isOpenAccount({ status, must_change_password }: AccountState): boolean {
  return status === 'active' && !must_change_password;
}
