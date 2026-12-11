import type { Page } from '@playwright/test';

import { SEED, SEED_VERSION } from '../../src/app/data/mock/fixtures/seed';
import type { MockTables } from '../../src/app/data/mock/mock-tables';
import {
  ADMIN_ID,
  DAM_STUDENT_IDS,
  DAW_STUDENT_IDS,
  FIRST_SIGN_IN_STUDENT_ID,
  NEW_STUDENT_IDS,
  NEW_TEACHER_ID,
  OTHER_TEACHER_ID,
  TEACHER_ID,
} from '../../src/app/data/mock/fixtures/users';
import { WELCOME_VERSIONS } from '../../src/app/core/guide/welcome-versions';

/** Seed users of each role, the same ones the dev toolbar offers. */
export const USERS = {
  student: DAW_STUDENT_IDS[0],
  /** Hugo: exercises in every status and hints asked, for the screenshots of the catalog. */
  studentHalfway: DAW_STUDENT_IDS[1],
  /** Aya: many exercises submitted; with `onlySubmittedVisible`, the congratulations of the catalog. */
  studentDone: DAW_STUDENT_IDS[2],
  /** Elena, of 1.º DAM B: other subjects than Lucía's. */
  studentOtherClass: DAM_STUDENT_IDS[0],
  /** Marina, new this year and in no class yet: the empty catalog. */
  studentWithoutClass: NEW_STUDENT_IDS[0],
  /** Claudia, with the password the administration gave her: «Elige tu contraseña» (7.4i3). */
  firstSignIn: FIRST_SIGN_IN_STUDENT_ID,
  teacher: TEACHER_ID,
  /** Javier, of 1.º DAM B, who also gives «Desdoble inglés» in Marta's 1.º DAW A. */
  otherTeacher: OTHER_TEACHER_ID,
  /** A teacher without classes: the empty states of the teacher's screens. */
  teacherWithoutGroups: NEW_TEACHER_ID,
  admin: ADMIN_ID,
} as const;

/** localStorage keys of the mock data (data/mock/mock-db.ts and mock-network.ts). */
export const MOCK_DB_KEY = 'tutoria.mock-db';
const SESSION_KEY = 'tutoria.mock-session';
const LATENCY_KEY = 'tutoria.mock-latency';

/** The «Lenta» latency of the dev toolbar, to see the loading states (skeletons after 300 ms). */
export const SLOW_LATENCY = { min: 1500, max: 3000 } as const;

/**
 * Wait for the first page with SLOW_LATENCY: before the first navigation go the session and then the
 * preferences of its account (7.4h2, D-127), up to `max` each, and the 5 s of an `expect` after them.
 */
export const SLOW_START = { timeout: 2 * SLOW_LATENCY.max + 5_000 } as const;

/** No wait at all, as the dev toolbar's «Sin espera»: the default of the tests. */
const NO_LATENCY = { min: 0, max: 0 } as const;

/** When the seed user saw the notice on the registered data, for the tests that skip it. */
const NOTICE_SEEN_AT = '2026-09-15T08:00:00.000Z';

/** A change of the seed for one test, made from the data so it holds when the seed grows. */
export type SeedVariant = (tables: MockTables) => MockTables;

/**
 * The seed with everything `userId` sees already done: hides from the class each exercise they have
 * not submitted, takes them out of the groups where they submitted nothing, and drops their open
 * attempts (a practice started again would be offered to pick up). The seed has no such student, as
 * every class keeps work to do (step 7.1a1).
 */
export function onlySubmittedVisible(userId: string): SeedVariant {
  return (tables) => {
    const submitted = new Set(
      tables.attempts
        .filter((attempt) => attempt.userId === userId && attempt.status === 'submitted')
        .map((attempt) => attempt.assignmentId),
    );
    const groupsWithWork = new Set(
      tables.assignments.filter(({ id }) => submitted.has(id)).map(({ groupId }) => groupId),
    );
    return {
      ...tables,
      assignments: tables.assignments.map((assignment) =>
        submitted.has(assignment.id) ? assignment : { ...assignment, isHidden: true },
      ),
      attempts: tables.attempts.filter(
        (attempt) => attempt.userId !== userId || attempt.status === 'submitted',
      ),
      enrollments: tables.enrollments.filter(
        (enrollment) => enrollment.userId !== userId || groupsWithWork.has(enrollment.groupId),
      ),
    };
  };
}

/**
 * The mock database as MockDb saves it, with the notice seen by `userId` if `noticeSeen`: since
 * step 2.2 the notice lives in `app_user.privacy_notice_seen_at` (D-041), so it is part of the data,
 * not a key of its own. The welcome of the guided help (7.0a) is seen, also in the tests of the
 * notice: it comes after the notice, and it would cover the screens under test and take the focus.
 * Only the tests of the welcome leave it unseen (`welcomeSeen`).
 */
function databaseFor(
  userId: string,
  variant: SeedVariant,
  noticeSeen: boolean,
  welcomeSeen: boolean,
): string {
  const tables = variant(SEED);
  const users = noticeSeen
    ? tables.users.map((user) =>
        user.id === userId ? { ...user, privacyNoticeSeenAt: NOTICE_SEEN_AT } : user,
      )
    : tables.users;
  const guideStates = welcomeSeen
    ? { [userId]: { welcome: Math.max(...Object.values(WELCOME_VERSIONS)) } }
    : {};
  return JSON.stringify({ version: SEED_VERSION, tables: { ...tables, users, guideStates } });
}

/**
 * Starts every page of the test with the given session (or none) and without simulated latency, as
 * the dev toolbar would leave it, and with the notice on the registered data and the welcome of the
 * guided help already seen, unless a test about them says otherwise (`welcomeSeen`, step 7.1c2).
 * `latency` slows the
 * simulated network down to see the loading states, and `seed` changes the data for one test. It
 * must run before the first `page.goto()`.
 */
export async function startAs(
  page: Page,
  userId: string | null,
  {
    dataNoticeSeen = true,
    welcomeSeen = true,
    latency = NO_LATENCY,
    seed = (tables) => tables,
  }: {
    dataNoticeSeen?: boolean;
    welcomeSeen?: boolean;
    latency?: { min: number; max: number };
    seed?: SeedVariant;
  } = {},
): Promise<void> {
  await page.addInitScript(
    ({ dbKey, sessionKey, latencyKey, userId, database, latency }) => {
      // Only on the first load of the test: later reloads keep what the app saved (sign out…)
      if (sessionStorage.getItem('e2e-started')) return;
      sessionStorage.setItem('e2e-started', 'yes');
      localStorage.clear();
      localStorage.setItem(latencyKey, JSON.stringify(latency));
      if (userId) localStorage.setItem(sessionKey, userId);
      if (database) localStorage.setItem(dbKey, database);
    },
    {
      dbKey: MOCK_DB_KEY,
      sessionKey: SESSION_KEY,
      latencyKey: LATENCY_KEY,
      userId,
      database: userId ? databaseFor(userId, seed, dataNoticeSeen, welcomeSeen) : null,
      latency,
    },
  );
}

/**
 * Goes on as another user of the same simulated data, with what the teacher just changed, as the
 * user menu of the dev toolbar would: the next page opens with their session, their notice on the
 * registered data and the welcome of the guided help already seen (step 7.1b2).
 */
export async function switchUser(page: Page, userId: string): Promise<void> {
  await page.evaluate(
    ({ dbKey, sessionKey, userId, seenAt, welcome }) => {
      const saved = JSON.parse(localStorage.getItem(dbKey) ?? 'null') as {
        tables: {
          users: { id: string; privacyNoticeSeenAt: string | null }[];
          guideStates: Record<string, { welcome: number }>;
        };
      } | null;
      if (saved) {
        const { tables } = saved;
        tables.users = tables.users.map((user) =>
          user.id === userId ? { ...user, privacyNoticeSeenAt: seenAt } : user,
        );
        tables.guideStates = { ...tables.guideStates, [userId]: { welcome } };
        localStorage.setItem(dbKey, JSON.stringify(saved));
      }
      localStorage.setItem(sessionKey, userId);
    },
    {
      dbKey: MOCK_DB_KEY,
      sessionKey: SESSION_KEY,
      userId,
      seenAt: NOTICE_SEEN_AT,
      welcome: Math.max(...Object.values(WELCOME_VERSIONS)),
    },
  );
}

/**
 * A second tab of the same browser, signed in as another user of the same simulated data: the
 * teacher watching while a student works, with what one does reaching the other without a reload
 * (the tabs share the database through `localStorage` events, as the Realtime of Supabase does
 * between browsers, step 7.4g4).
 *
 * The simulated session lives in `localStorage` too, shared by every tab and followed on the
 * `storage` event, so a second user in it would sign the first one out. In this tab the session
 * key goes to `sessionStorage`, which is its own. Open it after `startAs` and the first
 * `page.goto()` of the first tab, and go to its first page with the returned page.
 */
export async function openSecondTab(page: Page, userId: string): Promise<Page> {
  const other = await page.context().newPage();
  await other.addInitScript(
    ({ dbKey, sessionKey, userId, seenAt, welcome }) => {
      const own = sessionStorage;
      const shared = Storage.prototype;
      const { getItem, setItem, removeItem } = shared;
      shared.getItem = function (key: string) {
        return this === localStorage && key === sessionKey
          ? own.getItem(key)
          : getItem.call(this, key);
      };
      shared.setItem = function (key: string, value: string) {
        if (this === localStorage && key === sessionKey) own.setItem(key, value);
        else setItem.call(this, key, value);
      };
      shared.removeItem = function (key: string) {
        if (this === localStorage && key === sessionKey) own.removeItem(key);
        else removeItem.call(this, key);
      };
      // Only on the first load of this tab: a reload keeps what the app saved (sign out…)
      if (own.getItem('e2e-started')) return;
      own.setItem('e2e-started', 'yes');
      own.setItem(sessionKey, userId);
      const saved = JSON.parse(getItem.call(localStorage, dbKey) ?? 'null') as {
        tables: {
          users: { id: string; privacyNoticeSeenAt: string | null }[];
          guideStates: Record<string, { welcome: number }>;
        };
      } | null;
      if (!saved) return;
      const { tables } = saved;
      tables.users = tables.users.map((user) =>
        user.id === userId ? { ...user, privacyNoticeSeenAt: seenAt } : user,
      );
      tables.guideStates = { ...tables.guideStates, [userId]: { welcome } };
      setItem.call(localStorage, dbKey, JSON.stringify(saved));
    },
    {
      dbKey: MOCK_DB_KEY,
      sessionKey: SESSION_KEY,
      userId,
      seenAt: NOTICE_SEEN_AT,
      welcome: Math.max(...Object.values(WELCOME_VERSIONS)),
    },
  );
  return other;
}
