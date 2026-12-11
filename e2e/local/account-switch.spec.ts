import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { signOut } from '../support/admin';
import { globeProgress, openHelp, waitForGlobe } from '../support/guide';
import {
  acceptDataNotice,
  enterTeacherLocal,
  fillSignIn,
  LOCAL_API,
  LOCAL_STUDENTS,
  signInTeacherLocal,
  skipWelcome,
} from '../support/local';

/** What the area of the teacher reads (the facts of its guided help among them, 7.4o3). */
const TEACHER_READS = [
  'managed_classes',
  'class_overview',
  'class_group',
  'exercise',
  'exercise_student_counts',
];
/**
 * What the area of the student reads: her assignments, and her own attempts, by her account. En
 * vivo reads `attempt` too, but by group (`exercise_assignment.group_id`), never by `user_id`.
 */
const STUDENT_READS = [/^exercise_assignment\?/, /^attempt\?.*&user_id=eq\./];
const FORBIDDEN = 403;
const STUDENT_WELCOME_START = /^Paso 1 de [57]$/;
const REST = `${LOCAL_API}/rest/v1/`;

/** The tables and functions of the REST API the page asks for, and the 403 it gets, from now on. */
function watchApi(page: Page) {
  /** Each request as its path under `rest/v1/`, with its query, `rpc/` left out. */
  const reads: string[] = [];
  const forbidden: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.startsWith(REST)) reads.push(url.slice(REST.length).replace(/^rpc\//, ''));
  });
  page.on('response', (response) => {
    if (response.url().startsWith(LOCAL_API) && response.status() === FORBIDDEN) {
      forbidden.push(response.url());
    }
  });
  return { reads, forbidden };
}

/** The table or function of a request. */
const nameOf = (read: string) => read.split(/[?/]/)[0];

const catalog = (page: Page) => page.getByRole('heading', { level: 1, name: 'Ejercicios' });

/** The guided help of the student: one of her tasks in the panel, none of the teacher's. */
async function expectStudentHelp(page: Page): Promise<void> {
  const panel = await openHelp(page);
  await expect(panel.getByRole('button', { name: /Conocer tus ejercicios/ })).toBeVisible();
  await expect(panel.getByRole('button', { name: /Conocer la sesión en vivo/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
}

/** And the other way round. */
async function expectTeacherHelp(page: Page): Promise<void> {
  const panel = await openHelp(page);
  await expect(panel.getByRole('button', { name: /Conocer la sesión en vivo/ })).toBeVisible();
  await expect(panel.getByRole('button', { name: /Conocer tus ejercicios/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
}

// Signing out and in with another account in the same tab, without loading the page (7.4o3): the
// root stores keep living, and the guided help kept the profile of the area before
test.describe('cambio de cuenta en la misma pestaña contra Supabase local', () => {
  test('de Marta a una alumna y de vuelta, también recargando, cada una con lo suyo', async ({
    page,
  }) => {
    test.slow();
    await signInTeacherLocal(page);
    await expect.poll(() => new URL(page.url()).pathname).toBe(APP_PATHS.teacher.live);
    await expectTeacherHelp(page);
    await signOut(page);

    await test.step('de Marta a la alumna', async () => {
      const api = watchApi(page);
      await fillSignIn(page, LOCAL_STUDENTS.accountSwitch);
      await acceptDataNotice(page);
      // Her own welcome, not the teacher's nor what Marta saw of hers
      expect((await waitForGlobe(page)).title).toBe('¡Hola, Andrei!');
      // The five steps of the student, seven with the two of the catalog when it shows them
      // already; the welcome of the teacher has twelve
      await expect(globeProgress(page)).toHaveText(STUDENT_WELCOME_START);
      await skipWelcome(page);
      await expect(catalog(page)).toBeVisible();
      await expectStudentHelp(page);

      await page.reload();
      await expect(catalog(page)).toBeVisible();
      await expectStudentHelp(page);

      expect(api.reads.some((read) => STUDENT_READS[0].test(read))).toBe(true);
      expect(api.reads.filter((read) => TEACHER_READS.includes(nameOf(read)))).toEqual([]);
      expect(api.forbidden).toEqual([]);
    });

    await signOut(page);

    await test.step('de la alumna a Marta', async () => {
      const api = watchApi(page);
      await enterTeacherLocal(page);
      await expect.poll(() => new URL(page.url()).pathname).toBe(APP_PATHS.teacher.live);
      await expectTeacherHelp(page);

      await page.reload();
      await expectTeacherHelp(page);

      expect(api.reads.map(nameOf)).toContain('managed_classes');
      expect(api.reads.filter((read) => STUDENT_READS.some((shape) => shape.test(read)))).toEqual(
        [],
      );
      expect(api.forbidden).toEqual([]);
    });
  });
});
