import { expect, test, type Browser, type Page, type Response } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { MOCK_PASSWORD } from '../../src/app/data/mock/fixtures/users';

/** The API of local Supabase (environment.local.ts): what a cut network stops reaching. */
export const LOCAL_API = 'http://127.0.0.1:55321';

/**
 * The publishable key of local Supabase, read from where the app takes it (environment.local.ts),
 * as `scripts/e2e-local.mjs` does: written once. Public by design, the same in every local
 * Supabase and already in the client: the RLS protects the data, not the key.
 */
export const PUBLISHABLE_KEY =
  /publishableKey: '([^']+)'/.exec(
    readFileSync(
      path.join(__dirname, '..', '..', 'src', 'environments', 'environment.local.ts'),
      'utf8',
    ),
  )?.[1] ?? '';

/**
 * Students of 1.º DAW A for the tests against local Supabase, one per test: they run in parallel on
 * one database, so no two tests touch the same attempts (or count runs against the same limit).
 * Lucía stays for the smoke test, which signs in with her demo account.
 */
export const LOCAL_STUDENTS = {
  smoke: 'lucia.martin@tutoria.test',
  /** Hugo asked for hints in several exercises: the catalog counts them from tutor_interaction. */
  hints: 'hugo.sanchez@tutoria.test',
  twoTabs: 'carmen.navarro@tutoria.test',
  twoTabsAxe: 'sofia.morales@tutoria.test',
  signOutElsewhere: 'iker.etxeberria@tutoria.test',
  draft: 'valentina.castro@tutoria.test',
  expired: 'adrian.lopez@tutoria.test',
  typicalMistake: 'nerea.torres@tutoria.test',
  infiniteLoop: 'omar.elidrissi@tutoria.test',
  rateLimit: 'paula.romero@tutoria.test',
  submitted: 'marc.puig@tutoria.test',
  /** Seen live by Marta (7.1b1): a run reaches the panel, a question the detail. */
  seenLive: 'alba.rubio@tutoria.test',
  askedLive: 'alex.ruiz@tutoria.test',
  /** Calls the tutor of a teacher's preview from outside the interface (7.1b2): refused. */
  previewRefused: 'noa.fernandez@tutoria.test',
  /** Changes her password from the user menu (7.4h2). */
  passwordChange: 'daniel.mendoza@tutoria.test',
  /** Gets a password from the administration and chooses her own on entering (7.4i3). */
  passwordReset: 'irene.delgado@tutoria.test',
  /** Asks the tutor in each of its four ways (7.4i1). */
  channels: 'samuel.okafor@tutoria.test',
  /** Keeps a conversation with the mascot and erases it all (7.4k2). */
  mascotErase: 'laura.herrera@tutoria.test',
  /** Asks for the conversation of the teacher from outside the interface (7.4o2). */
  teacherRefused: 'pablo.jimenez@tutoria.test',
  /** Signs in after Marta in the same tab, and Marta after her (7.4o3). */
  accountSwitch: 'andrei.popescu@tutoria.test',
} as const;

/** Their names, as the screens of the staff show them. */
export const LOCAL_STUDENT_NAMES = {
  passwordReset: 'Irene Delgado Cano',
} as const;

/** The account of the administration in the seed. */
export const LOCAL_ADMIN = 'admin@tutoria.test';

/** Marta, the teacher of 1.º DAW A, who follows those students live. */
export const LOCAL_TEACHER = 'marta.ibanez@tutoria.test';

/**
 * Javier, the teacher of 1.º DAM B, for the tests of the teacher's mascot (7.4o2): the tutor counts
 * the calls of each account of the staff, and Marta's are those of «Probar como alumno». Also for
 * Duplicar and «Copiar de otro grupo» (7.4g5b): his classes are none of the ones Marta's tests see.
 */
export const LOCAL_MASCOT_TEACHER = 'javier.ortega@tutoria.test';

/** Fills in the login form: the seed accounts of local Supabase share the test password. */
export async function fillSignIn(page: Page, email: string): Promise<void> {
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(MOCK_PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

/**
 * Signs a seed student in from the login, accepts the notice on the registered data and skips the
 * welcome of the guided help: no student of the seed has seen them yet (D-041, 7.0a).
 */
export async function signInLocal(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await fillSignIn(page, email);
  await acceptDataNotice(page);
  await skipWelcome(page);
}

/**
 * Signs a seed teacher in from the login and skips the welcome of the guided help unless it was
 * seen: teachers get no notice on the registered data (7.0b1). The tests share Marta and run in
 * parallel, so what the app reads of her guide state decides, not what shows first.
 */
export async function signInTeacherLocal(page: Page, email = LOCAL_TEACHER): Promise<void> {
  await page.goto('/login');
  await enterTeacherLocal(page, email);
}

/**
 * The same from the login already on screen, without loading the page again: the account that
 * comes in after another one in the same tab (7.4o3).
 */
export async function enterTeacherLocal(page: Page, email = LOCAL_TEACHER): Promise<void> {
  const guide = page.waitForResponse(
    (response) =>
      response.url().startsWith(`${LOCAL_API}/rest/v1/user_guide_state`) &&
      response.request().method() === 'GET',
  );
  await fillSignIn(page, email);
  const body: unknown = await (await guide).json();
  const row = (Array.isArray(body) ? body[0] : body) as { state?: { welcome?: number } } | null;
  if (row?.state?.welcome === undefined) await skipWelcome(page);
}

/**
 * A page in a browser of its own, with the options of the project (base URL, locale…): another
 * person, with a session of their own in local Supabase.
 */
export async function otherBrowser(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ ...test.info().project.use });
  return context.newPage();
}

/** Whether a response is the write of a table of local Supabase, not a read. */
function isWriteOf(table: string) {
  return (response: Response) =>
    response.url().startsWith(`${LOCAL_API}/rest/v1/${table}`) &&
    response.request().method() !== 'GET';
}

/**
 * «Entendido» in the notice on the registered data, once the catalog shows it, and the wait until
 * Supabase records it: a navigation right after would cancel the write, and the notice would show
 * again on the next page.
 */
export async function acceptDataNotice(page: Page): Promise<void> {
  const notice = page.getByRole('dialog', { name: 'Antes de empezar: tus datos' });
  await expect(notice).toBeVisible();
  const recorded = page.waitForResponse(isWriteOf('app_user'));
  await notice.getByRole('button', { name: 'Entendido' }).click();
  await expect(notice).toBeHidden();
  expect((await recorded).ok()).toBe(true);
}

/** «Saltar la bienvenida» of the guided help, and the wait until Supabase records it. */
export async function skipWelcome(page: Page): Promise<void> {
  const recorded = page.waitForResponse(isWriteOf('user_guide_state'));
  await page.getByRole('button', { name: 'Saltar la bienvenida' }).click();
  expect((await recorded).ok()).toBe(true);
}

/**
 * Cuts the network to local Supabase, as a lost connection would: the page itself keeps loading
 * from its own server, so a reload still works. Returns what brings it back.
 */
export async function cutLocalApi(page: Page): Promise<() => Promise<void>> {
  const pattern = `${LOCAL_API}/**`;
  await page.route(pattern, (route) => route.abort('internetdisconnected'));
  return () => page.unroute(pattern);
}

/** What `callApi` got back: the HTTP status and the body, parsed if it is JSON. */
export interface ApiResponse {
  readonly status: number;
  readonly body: unknown;
}

/**
 * Calls local Supabase as the signed-in user of the page, with their session, as a client that
 * skips the interface would: a table or RPC of the REST API (`rest/v1/…`) or an Edge Function
 * (`functions/v1/…`).
 */
export function callApi(
  page: Page,
  path: string,
  { method = 'GET', body }: { method?: string; body?: unknown } = {},
): Promise<ApiResponse> {
  return page.evaluate(
    async ({ api, key, path, method, body }) => {
      const sessionKey = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'));
      const token = (
        JSON.parse(localStorage.getItem(sessionKey ?? '') ?? '{}') as { access_token?: string }
      ).access_token;
      const response = await fetch(`${api}/${path}`, {
        method,
        headers: {
          apikey: key,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      let parsed: unknown = text;
      try {
        parsed = JSON.parse(text);
      } catch {
        // Not JSON: the text as it is
      }
      return { status: response.status, body: parsed };
    },
    { api: LOCAL_API, key: PUBLISHABLE_KEY, path, method, body },
  );
}
