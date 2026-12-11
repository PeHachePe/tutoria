import { expect, test, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import type { TutorChannel } from '../../src/app/shared/tutor-channel';
import { callApi, LOCAL_STUDENTS, signInLocal } from '../support/local';
import { callCard, fakeSpeech, finishTalking, hear, speechLog } from '../support/speech';
import { askAboutExample, conversation, questionField, sendQuestion } from '../support/tutor';
import { ASSIGNMENTS, openExercise, runCode, SUM_CODE } from '../support/workspace';

/** The questions of the student to the tutor, oldest first, as local Supabase keeps them. */
async function questionChannels(page: Page): Promise<(TutorChannel | null)[]> {
  const { body } = await callApi(
    page,
    'rest/v1/tutor_interaction?select=channel&trigger=eq.question&order=created_at',
  );
  return (body as { channel: TutorChannel | null }[]).map(({ channel }) => channel);
}

// How each question reached the tutor (row 7.4i1), against local Supabase: the function `tutor`
// keeps it with the answer. It needs the key of the AI provider (supabase/functions/.env), which the
// CI lacks; the rest of the row, with the simulated data, is in e2e/student
test.describe('el canal de cada pregunta contra Supabase local', () => {
  test('escrita, dictada, con «Pregúntale al tutor» y en la llamada, cada una con el suyo', async ({
    page,
  }) => {
    test.slow();
    await fakeSpeech(page, { recognition: 'available' });
    await signInLocal(page, LOCAL_STUDENTS.channels);
    await openExercise(page, ASSIGNMENTS.notStarted);

    // Typed
    const answered = page.waitForResponse('**/functions/v1/tutor');
    await questionField(page).fill('¿Qué tiene que devolver la función?');
    await questionField(page).press('Enter');
    test.skip(
      !(await answered).ok(),
      'El tutor no responde: falta la clave de IA de supabase/functions/.env',
    );
    await expect(conversation(page).locator('time')).toHaveCount(2);
    await expect(conversation(page).getByText('El tutor está escribiendo…')).toHaveCount(0);

    // Dictated: «Dictar» turns the voice on and listens
    await page.getByRole('button', { name: 'Dictar' }).click();
    await expect.poll(async () => (await speechLog(page)).listening).toBe(true);
    await hear(page, 'Cómo recorro el vector');
    await expect(questionField(page)).toHaveValue('Cómo recorro el vector');
    await sendQuestion(page);

    // From the shortcut of a failed example
    await runCode(page, SUM_CODE.partial);
    const before = await conversation(page).locator('time').count();
    await askAboutExample(page).click();
    await expect(conversation(page).locator('time')).toHaveCount(before + 2);
    await expect(conversation(page).getByText('El tutor está escribiendo…')).toHaveCount(0);

    // Said in the call
    await page.getByRole('button', { name: 'Llamar al tutor' }).click();
    await finishTalking(page);
    await hear(page, 'Por qué falla el primer ejemplo');
    await expect.poll(() => questionChannels(page)).toHaveLength(4);
    await callCard(page).getByRole('button', { name: 'Colgar' }).click();

    expect(await questionChannels(page)).toEqual(['typed', 'dictated', 'shortcut', 'call']);

    // What «Datos registrados» says it keeps of them
    await page.goto(APP_PATHS.student.data);
    await expect(
      page.getByText(
        'si la pregunta la escribiste, la dictaste, la hiciste en la llamada o con un atajo',
      ),
    ).toBeVisible();
    await expect(
      page.getByText('Cuándo pegas o arrastras texto al editor y cuánto.'),
    ).toBeVisible();
  });
});
