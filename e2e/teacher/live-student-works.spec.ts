import { expect, test } from '@playwright/test';

import { fixtureId } from '../../src/app/data/mock/fixtures/fixture-id';
import { startAs, openSecondTab, USERS } from '../support/session';
import { askForHint } from '../support/tutor';
import { exercisePath } from '../support/workspace';
import { expectLiveLoaded, GROUPS, liveUrl, studentTab } from '../support/teacher';

/**
 * «Validar un correo electrónico» (Tema 1 of the web group) as Aya left it on 29/10: tests failing
 * and one hint asked. It is the only open attempt of that group, from another day (step 7.4n3).
 */
const OLD_ATTEMPT = {
  assignment: fixtureId('assignment', 909),
  title: 'Validar un correo electrónico',
} as const;

const WIDE = { width: 1440, height: 900 } as const;

// The teacher watching the live panel while a student works, in two tabs of the same browser
test.describe('el docente ve trabajar al alumnado sin recargar', () => {
  test.use({ viewport: WIDE });

  test('una pista en un intento de otro día la pone en «Trabajando ahora» con las de antes', async ({
    page,
  }) => {
    await startAs(page, USERS.teacher);
    await page.goto(liveUrl(GROUPS.web, 'all'));
    await expectLiveLoaded(page);
    await expect(page.getByText('Fuera de clase', { exact: true })).toBeVisible();
    await expect(page.getByText('Ahora no hay nadie trabajando.')).toBeVisible();

    const student = await openSecondTab(page, USERS.studentDone);
    await student.goto(exercisePath(OLD_ATTEMPT.assignment));
    await expect(student.getByRole('heading', { level: 1, name: OLD_ATTEMPT.title })).toBeVisible();
    await askForHint(student);

    // Without reloading: the panel is in class, and Aya is working with her hints of before and the new
    await expect(page.getByText('En directo', { exact: true })).toBeVisible();
    await expect(page.getByText('Trabajando ahora: 1 de 24.')).toBeVisible();
    await expect(studentTab(page, 'Trabajando ahora')).toContainText('1');
    const row = page.getByRole('row').filter({ hasText: 'Aya Benali Haddad' });
    await expect(row).toContainText('2 (nivel 2)');
    await expect(row).toContainText(OLD_ATTEMPT.title);
    await expect(row).toContainText('Ahora mismo');
    await expect(page.getByRole('region', { name: 'Dónde está la clase' })).toContainText(
      OLD_ATTEMPT.title,
    );
  });
});
