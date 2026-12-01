import { test } from '@playwright/test';

import { failNextRequest } from '../support/dev-toolbar';
import { fillSignIn } from '../support/local';
import { startAs, USERS } from '../support/session';
import { tabAndSessionTests } from '../support/tab-and-session-tests';

/** Lucía's email, for the login after the session ends (data/mock/fixtures/users.ts). */
const STUDENT_EMAIL = 'lucia.martin@tutoria.test';

// Two tabs, the session and the draft (ficha 03, rows 2.2 and 2.5c) with the simulated data; the
// same tests run against local Supabase in e2e/local/
test.describe('pestañas y sesión', () => {
  tabAndSessionTests({
    signIn: (page) => startAs(page, USERS.student),
    signInAgain: (page) => fillSignIn(page, STUDENT_EMAIL),
    cutNetwork: async (page) => {
      await failNextRequest(page, 'Sin conexión');
      return async () => undefined;
    },
    expireSessionOnRun: (page) => failNextRequest(page, 'Sesión caducada'),
  });
});
