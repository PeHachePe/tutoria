import { expect, test, type Locator, type Page } from '@playwright/test';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { fixtureId } from '../../src/app/data/mock/fixtures/fixture-id';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { openSecondTab, startAs, USERS } from '../support/session';
import { expectLiveLoaded, GROUPS, liveUrl, queue } from '../support/teacher';
import { askTutor, conversation, tutorToggle } from '../support/tutor';
import { ASSIGNMENTS, exercisePath, openExercise } from '../support/workspace';

const QUESTION = '¿Qué tiene que devolver la función?';
const OTHER_QUESTION = '¿Y si el vector está vacío?';
const ANOTHER_WAY = 'Explícamelo de otra forma';

/** «Validar un correo electrónico», the open attempt Aya left in the web group (step 7.4n3). */
const AYA_ATTEMPT = {
  assignment: fixtureId('assignment', 909),
  title: 'Validar un correo electrónico',
} as const;

/** The thumbs under an answer: one group per answer of the tutor. */
function ratings(page: Page): Locator {
  return conversation(page).getByRole('group', { name: '¿Te ha ayudado? Lo verá tu docente.' });
}

function thumbDown(group: Locator): Locator {
  return group.getByRole('button', { name: 'No me ha ayudado' });
}

function thumbUp(group: Locator): Locator {
  return group.getByRole('button', { name: 'Sí, me ha ayudado' });
}

// «¿Te ha ayudado?» under the answers of the tutor (step 7.4i4, D-152), with the simulated data
test.describe('«¿Te ha ayudado?»', () => {
  test.describe('el alumno', () => {
    test.beforeEach(async ({ page }) => {
      await startAs(page, USERS.student);
      await openExercise(page, ASSIGNMENTS.notStarted);
    });

    test('«No me ha ayudado» deja el pulgar marcado y ofrece «Explícamelo de otra forma», que pregunta al tutor', async ({
      page,
    }) => {
      await askTutor(page, QUESTION);
      const [answer] = await ratings(page).all();
      await expect(answer).toContainText('¿Te ha ayudado?');
      await expect(thumbDown(answer)).toHaveAttribute('aria-pressed', 'false');
      await expect(thumbUp(answer)).toHaveAttribute('aria-pressed', 'false');

      await thumbDown(answer).click();

      await expect(thumbDown(answer)).toHaveAttribute('aria-pressed', 'true');
      await expect(thumbUp(answer)).toHaveAttribute('aria-pressed', 'false');
      const suggested = conversation(page).getByRole('list', { name: 'Respuestas sugeridas' });
      await expect(suggested.getByRole('button')).toHaveText([ANOTHER_WAY]);

      await suggested.getByRole('button', { name: ANOTHER_WAY }).click();
      await expect(conversation(page).getByText(ANOTHER_WAY, { exact: true })).toBeVisible();
      await expect(ratings(page)).toHaveCount(2);
      await expect(conversation(page).getByText('El tutor está escribiendo…')).toHaveCount(0);
      // The new answer is not rated yet, and the question in words moves to it
      const [first, second] = await ratings(page).all();
      await expect(thumbDown(first)).toHaveAttribute('aria-pressed', 'true');
      await expect(thumbDown(second)).toHaveAttribute('aria-pressed', 'false');
    });

    test('lo marcado sigue tras recargar, y pulsar el mismo pulgar lo quita y quita la oferta', async ({
      page,
    }) => {
      await askTutor(page, QUESTION);
      await thumbDown((await ratings(page).all())[0]).click();
      await expect(thumbDown(ratings(page).first())).toHaveAttribute('aria-pressed', 'true');

      await page.reload();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(thumbDown(ratings(page).first())).toHaveAttribute('aria-pressed', 'true');
      await expect(conversation(page).getByRole('button', { name: ANOTHER_WAY })).toBeVisible();

      await thumbDown(ratings(page).first()).click();
      await expect(thumbDown(ratings(page).first())).toHaveAttribute('aria-pressed', 'false');
      await expect(conversation(page).getByRole('button', { name: ANOTHER_WAY })).toHaveCount(0);
      await page.reload();
      await expect(thumbDown(ratings(page).first())).toHaveAttribute('aria-pressed', 'false');
    });

    test('«Sí, me ha ayudado» se marca y no ofrece nada más; cambiar de opinión pasa al otro pulgar', async ({
      page,
    }) => {
      await askTutor(page, QUESTION);
      const answer = ratings(page).first();

      await thumbUp(answer).click();
      await expect(thumbUp(answer)).toHaveAttribute('aria-pressed', 'true');
      await expect(conversation(page).getByRole('button', { name: ANOTHER_WAY })).toHaveCount(0);

      await thumbDown(answer).click();
      await expect(thumbDown(answer)).toHaveAttribute('aria-pressed', 'true');
      await expect(thumbUp(answer)).toHaveAttribute('aria-pressed', 'false');
    });

    test('la pregunta «¿Te ha ayudado?» solo sale en palabras bajo la última respuesta', async ({
      page,
    }) => {
      await askTutor(page, QUESTION);
      await askTutor(page, OTHER_QUESTION);

      const [first, second] = await ratings(page).all();
      await expect(first).not.toContainText('¿Te ha ayudado?');
      await expect(second).toContainText('¿Te ha ayudado?');
    });

    test('en la conversación general de la mascota no hay pulgares', async ({ page }) => {
      await page.goto(APP_PATHS.student.catalog);
      await tutorToggle(page).click();

      await askTutor(page, '¿Qué me queda por hacer?');

      await expect(conversation(page).getByText('Ha consultado tu progreso')).toBeVisible();
      await expect(ratings(page)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'No me ha ayudado' })).toHaveCount(0);
    });

    test(
      'accesibilidad: pasa axe con los pulgares sin marcar y marcados',
      A11Y,
      async ({ page }) => {
        test.slow();
        await askTutor(page, QUESTION);
        await expectNoAxeViolations(page, 'pulgares sin marcar');

        await thumbDown(ratings(page).first()).click();
        await expect(conversation(page).getByRole('button', { name: ANOTHER_WAY })).toBeVisible();
        await expectNoAxeViolations(page, 'pulgar abajo y «Explícamelo de otra forma»');
      },
    );
  });

  test.describe('el docente', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    /** Aya asks the tutor twice in her open attempt of the web group and says neither helped. */
    async function ayaSaysTwoAnswersDidNotHelp(page: Page): Promise<Page> {
      const student = await openSecondTab(page, USERS.studentDone);
      await student.goto(exercisePath(AYA_ATTEMPT.assignment));
      await expect(
        student.getByRole('heading', { level: 1, name: AYA_ATTEMPT.title }),
      ).toBeVisible();
      for (const question of [QUESTION, OTHER_QUESTION]) {
        await askTutor(student, question);
        await thumbDown(ratings(student).last()).click();
        await expect(thumbDown(ratings(student).last())).toHaveAttribute('aria-pressed', 'true');
      }
      return student;
    }

    test('el detalle del intento dice «No le sirvió» en esa respuesta y la ficha lo cuenta', async ({
      page,
    }) => {
      await startAs(page, USERS.teacher);
      await page.goto(liveUrl(GROUPS.web, 'all'));
      await expectLiveLoaded(page);
      await ayaSaysTwoAnswersDidNotHelp(page);

      await page
        .getByRole('row')
        .filter({ hasText: 'Aya Benali Haddad' })
        .getByRole('link')
        .first()
        .click();

      await expect(page).toHaveURL(new RegExp(`${APP_PATHS.teacher.live}/`));
      await expect(page.getByText('No le sirvió').first()).toBeVisible();
      await expect(page.getByText('2 respuestas del tutor no le sirvieron')).toBeVisible();
    });

    test('con dos pulgares abajo seguidos, En vivo pone al alumno en la cola, y uno arriba lo quita', async ({
      page,
    }) => {
      await startAs(page, USERS.teacher);
      await page.goto(liveUrl(GROUPS.web, 'all'));
      await expectLiveLoaded(page);

      const student = await ayaSaysTwoAnswersDidNotHelp(page);

      await expect(queue(page)).toContainText('Aya Benali Haddad');
      await expect(queue(page)).toContainText(
        'Dice que las 2 últimas respuestas del tutor no le sirven',
      );

      // She takes the last thumb back: it is not two in a row any more
      await thumbDown(ratings(student).last()).click();
      await expect(thumbDown(ratings(student).last())).toHaveAttribute('aria-pressed', 'false');
      await expect(queue(page)).not.toContainText(
        'Dice que las 2 últimas respuestas del tutor no le sirven',
      );
    });
  });
});
