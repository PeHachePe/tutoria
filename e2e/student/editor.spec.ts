import { expect, test } from '@playwright/test';

import { A11Y, expectNoAxeViolations } from '../support/axe';
import { failNextRequest } from '../support/dev-toolbar';
import { VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';
import {
  ASSIGNMENTS,
  editor,
  openExercise,
  SUM_CODE,
  SUM_TITLE,
  writeCode,
} from '../support/workspace';

const PHONE = VIEWPORTS[0];
const SEARCH_TITLE = 'Buscar la primera aparición de un valor';

// The editor and its autosave (ficha 03, step 1.4) with the simulated data
test.describe('editor y autoguardado', () => {
  for (const { state, assignment } of [
    { state: 'editable', assignment: ASSIGNMENTS.notStarted },
    { state: 'entregado', assignment: ASSIGNMENTS.submitted },
  ]) {
    test(`accesibilidad: pasa axe con el editor ${state} en cada ancho`, A11Y, async ({ page }) => {
      test.slow();
      await startAs(page, USERS.student);
      await openExercise(page, assignment);
      for (const { name, width, height } of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        if (width === PHONE.width) await page.getByRole('tab', { name: 'Código' }).click();
        await expect(editor(page)).toBeVisible();
        await expectNoAxeViolations(page, `editor ${state}, ${name}`);
      }
    });
  }

  test('escribir guarda el código, que sigue ahí al recargar, y el estado pasa a «En curso»', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.passed, SEARCH_TITLE);
    const main = page.getByRole('main');
    await expect(main.getByText('Superado')).toBeVisible();

    const code = 'function indexOf(values, target) {\n  return -1;\n}\n';
    await writeCode(page, code);
    await expect(main.getByText('En curso')).toBeVisible();
    await expect(page.getByText('Guardando…')).toBeVisible();
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();

    await page.reload();
    await expect(editor(page)).toHaveText(code.trimEnd().split('\n').join(''));
    await expect(main.getByText('En curso')).toBeVisible();
  });

  test('un intento nuevo invita a escribir la función, y el texto se va al escribir', async ({
    page,
  }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    const placeholder = page.getByText('Escribe aquí la función sum');
    await expect(placeholder).toBeVisible();
    await editor(page).click();
    await page.keyboard.insertText('f');
    await expect(placeholder).toBeHidden();
  });

  test('Tab sangra y Esc seguido de Tab sale del editor', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    const area = editor(page);
    await area.click();
    await page.keyboard.press('Tab');
    await page.keyboard.insertText('x');
    await expect(area).toBeFocused();
    await expect(area).toHaveText(/^\s+x$/);
    await expect(area).toHaveAccessibleDescription(/Esc/);

    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expect(area).not.toBeFocused();
  });

  test('si falla el guardado, «No se ha guardado» con «Reintentar» lo guarda', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await editor(page).waitFor();
    await failNextRequest(page, 'Sin conexión');
    await writeCode(page, SUM_CODE.partial);
    await expect(page.getByRole('alert')).toContainText('No se ha guardado');

    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('cerrar con cambios sin guardar pregunta antes; ya guardado, no', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await writeCode(page, SUM_CODE.partial);
    const dialog = page.waitForEvent('dialog');
    await page.close({ runBeforeUnload: true });
    const asked = await dialog;
    expect(asked.type()).toBe('beforeunload');
    await asked.dismiss();
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();

    let askedAgain = false;
    page.on('dialog', (shown) => {
      askedAgain = true;
      void shown.accept();
    });
    await page.close({ runBeforeUnload: true });
    expect(askedAgain).toBe(false);
  });

  test('un intento entregado se lee sin indicador de guardado', async ({ page }) => {
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.submitted, SUM_TITLE);
    await expect(editor(page)).toHaveAttribute('aria-readonly', 'true');
    await expect(page.getByText(/Entregado el \d/)).toBeVisible();
    await expect(page.getByText(/^(Guardando…|Guardado)$/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Formatear el código' })).toHaveCount(0);
  });

  test('en el móvil, el editor se carga al abrir la pestaña «Código»', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await startAs(page, USERS.student);
    await openExercise(page, ASSIGNMENTS.notStarted);
    await expect(editor(page)).toHaveCount(0);
    await page.getByRole('tab', { name: 'Código' }).click();
    await expect(editor(page)).toBeVisible();
  });
});
