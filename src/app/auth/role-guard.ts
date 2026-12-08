import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import type { Role } from '../data/user';
import { AuthStore } from './auth-store';
import { loginRedirect, passwordChangeRedirect } from './login-redirect';

/**
 * Lets the given roles match the route (2.2). Without a session it sends the user to the login,
 * with the page asked for in `?redirect=` so the login can come back to it (afterSignInPath); with
 * a password given by the administration, to change it first, which goes on to that page too
 * (7.4i3, D-151); with another role the route does not exist for them, so the navigation ends in
 * the not found page.
 */
export function roleGuard(...roles: Role[]): CanMatchFn {
  return (_route, segments, { queryParams }) => {
    const auth = inject(AuthStore);
    const role = auth.role();
    if (role && !auth.mustChangePassword()) return roles.includes(role);
    const router = inject(Router);
    const asked = router.serializeUrl(
      router.createUrlTree(
        segments.map((segment) => segment.path),
        { queryParams },
      ),
    );
    return role ? passwordChangeRedirect(router, asked) : loginRedirect(router, asked);
  };
}
