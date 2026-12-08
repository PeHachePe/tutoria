import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { AuthStore } from './auth-store';
import { homeOrLogin } from './home-path';

/**
 * The page of the first password (7.4i3) is only for whoever has to change the one the
 * administration gave them: without a session it leads to the login, and once changed, home.
 */
export const passwordChangeGuard: CanMatchFn = () => {
  const auth = inject(AuthStore);
  return auth.mustChangePassword() || inject(Router).parseUrl(homeOrLogin(auth.role()));
};
