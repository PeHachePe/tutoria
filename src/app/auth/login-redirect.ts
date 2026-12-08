import { Router, UrlTree } from '@angular/router';

import { APP_PATHS, REDIRECT_PARAM } from '../core/app-paths';

/** The login, with the page to come back to after signing in (`?redirect=`, afterSignInPath). */
export function loginRedirect(router: Router, returnUrl: string): UrlTree {
  return router.createUrlTree([APP_PATHS.login], {
    queryParams: { [REDIRECT_PARAM]: returnUrl },
  });
}

/**
 * The page to change the password the administration gave (7.4i3), with the page to go on to once
 * changed (`?redirect=`, afterSignInPath).
 */
export function passwordChangeRedirect(router: Router, returnUrl: string): UrlTree {
  return router.createUrlTree([APP_PATHS.passwordChange], {
    queryParams: { [REDIRECT_PARAM]: returnUrl },
  });
}
