import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import {
  callApi,
  LOCAL_ADMIN,
  LOCAL_MASCOT_TEACHER,
  LOCAL_STUDENTS,
  otherBrowser,
  signInLocal,
  signInTeacherLocal,
} from '../support/local';
import { conversation, questionField, tutorToggle } from '../support/tutor';

const TUTOR = 'functions/v1/tutor';

/** A question of the mascot, as the app sends it, with what each case changes. */
function mascotBody(fields: Record<string, unknown>): Record<string, unknown> {
  return {
    requestId: crypto.randomUUID(),
    message: '¿Quién necesita ayuda?',
    language: 'es',
    ...fields,
  };
}

/** The data of a tool only the teacher has, as the app sends them back to the model. */
const TEACHER_RESULTS = [{ name: 'getTeacherGroups', arguments: {}, result: [] }];

/** Why the function `tutor` refuses each case (tutor.ts): the role, never the request. */
const REFUSED = {
  studentsConversation: 'The conversation of a student is not a teacher’s',
  teachersConversation: 'The conversation of a teacher is not a student’s',
  admin: 'Only a student or a teacher talks to the mascot',
} as const;

/** Asks the function `tutor` with the session of the page: its status and its message. */
async function askAs(
  page: Page,
  body: Record<string, unknown>,
): Promise<{ status: number; message?: string }> {
  const response = await callApi(page, TUTOR, { method: 'POST', body });
  return { status: response.status, message: (response.body as { message?: string }).message };
}

/** A 403 for that reason. */
function refused(message: string) {
  return { status: 403, message };
}

/** How many rows of the general conversation local Supabase keeps for the user of the page. */
async function generalRows(page: Page): Promise<number> {
  const { body } = await callApi(page, 'rest/v1/general_interaction?select=id');
  return (body as unknown[]).length;
}

// The mascot of the teacher against local Supabase (rows 7.4o1 and 7.4o2, D-174, D-175): the names
// of the students never reach the AI provider, nothing of hers is kept, and the account decides
// whose conversation it is, never the request. Its answer needs the key of the AI provider
// (supabase/functions/.env), which the CI lacks; the refusals do not
test.describe('la mascota del docente contra Supabase local', () => {
  test('contesta sin mandar ningún nombre de alumno y sin dejar filas del docente', async ({
    page,
  }) => {
    test.slow();
    const bodies: string[] = [];
    page.on('request', (request) => {
      if (request.url().endsWith(TUTOR)) bodies.push(request.postData() ?? '');
    });
    await signInTeacherLocal(page, LOCAL_MASCOT_TEACHER);
    const { body } = await callApi(page, 'rest/v1/app_user?select=name&role=eq.student');
    const names = (body as { name: string }[]).map(({ name }) => name);
    expect(names.length).toBeGreaterThan(0);

    await page.goto(APP_PATHS.teacher.live);
    await tutorToggle(page).click();
    const answered = page.waitForResponse(`**/${TUTOR}`);
    await questionField(page).fill('¿Quién necesita ayuda ahora en mis grupos?');
    await questionField(page).press('Enter');
    test.skip(
      !(await answered).ok(),
      'El tutor no responde: falta la clave de IA de supabase/functions/.env',
    );
    await expect(conversation(page).locator('time')).toHaveCount(2);
    await expect(conversation(page).getByText('El tutor está escribiendo…')).toHaveCount(0);

    expect(bodies.length).toBeGreaterThan(0);
    for (const sent of bodies) {
      for (const name of names) {
        // Each part of the name: the tools give it whole, the answer could use the first name
        for (const part of name.split(' ').filter((word) => word.length > 3)) {
          expect(sent, `«${part}» de ${name}`).not.toContain(part);
        }
      }
    }
    expect(await generalRows(page)).toBe(0);
  });

  test('el docente sin el turno de su pestaña o con una página del alumno recibe un 403', async ({
    page,
  }) => {
    await signInTeacherLocal(page, LOCAL_MASCOT_TEACHER);
    // Without `session`, the body is the conversation of a student, kept in the account
    expect(await askAs(page, mascotBody({}))).toEqual(refused(REFUSED.studentsConversation));
    expect(await askAs(page, mascotBody({ session: [], page: 'catalog' }))).toEqual(
      refused(REFUSED.studentsConversation),
    );
    expect(await generalRows(page)).toBe(0);
  });

  test('la alumna que envía una página o datos del docente recibe un 403', async ({ browser }) => {
    const student = await otherBrowser(browser);
    await signInLocal(student, LOCAL_STUDENTS.teacherRefused);
    expect(await askAs(student, mascotBody({ session: [], page: 'live' }))).toEqual(
      refused(REFUSED.teachersConversation),
    );
    expect(await askAs(student, mascotBody({ session: [], results: TEACHER_RESULTS }))).toEqual(
      refused(REFUSED.teachersConversation),
    );
    expect(await generalRows(student)).toBe(0);
    await student.context().close();
  });

  test('la administración recibe un 403 con la conversación del docente y con la del alumno', async ({
    page,
  }) => {
    await signInTeacherLocal(page, LOCAL_ADMIN);
    expect(await askAs(page, mascotBody({ session: [], page: 'live' }))).toEqual(
      refused(REFUSED.admin),
    );
    expect(await askAs(page, mascotBody({}))).toEqual(refused(REFUSED.admin));
  });
});
