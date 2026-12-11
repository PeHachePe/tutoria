import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { accountRow, chooseOwnPassword, openUsers, signInAs, signOut } from '../support/admin';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import { CLASSES, groupsUrl, rosterTable, studentRow } from '../support/groups';
import { failNextRequest } from '../support/dev-toolbar';
import { expectNoPageScroll, VIEWPORTS } from '../support/layout';
import { startAs, USERS } from '../support/session';

/**
 * A list as secretaría pastes it: a header, «Apellidos, Nombre» in capitals, an email with an
 * account, a disabled one and a line repeated with other capitals.
 */
const PASTED_LIST = [
  'Alumno;Correo',
  'GARCÍA LÓPEZ, ANA;ana.garcia@tutoria.test',
  'Ruiz de la Fuente, Pablo;pablo.ruiz@tutoria.test',
  'Lucía Martín Gómez;lucia.martin@tutoria.test',
  'Raúl Medina Cortés;raul.medina@tutoria.test',
  'Pablo Ruiz;PABLO.RUIZ@tutoria.test',
].join('\n');

/** The two accounts that list creates, with their names as the accounts write them. */
const CREATED = [
  { name: 'Ana García López', email: 'ana.garcia@tutoria.test' },
  { name: 'Pablo Ruiz de la Fuente', email: 'pablo.ruiz@tutoria.test' },
] as const;

/** The class of this year they are enrolled in, as the select labels it. */
const CLASS_LABEL = /^1\.º DAW A · \d{4}\/\d{2}$/;

/** The names of the files of the credentials of that class. */
const FILES_TITLE = /^Credenciales 1\.º DAW A \d{4}-\d{2}$/;

/** «Alta de varios alumnos», opened from Users. */
async function openDialog(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Alta de varios…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Alta de varios alumnos' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Pastes a list and checks it, on to the review. */
async function review(dialog: Locator, list: string): Promise<void> {
  await dialog.getByRole('textbox', { name: 'Nombre y correo, uno por línea' }).fill(list);
  await dialog.getByRole('button', { name: 'Comprobar la lista' }).click();
  await expect(dialog.getByRole('region', { name: 'Se crean', exact: true })).toBeVisible();
}

/** Chooses the class to enroll them in. */
async function chooseClass(page: Page, dialog: Locator): Promise<void> {
  await dialog.getByRole('combobox', { name: 'Matricular en una clase' }).click();
  await page.getByRole('option', { name: CLASS_LABEL }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/**
 * Stands in for the print dialog of the browser, which a test cannot close: it keeps what the page
 * looks like while it prints, and then closes as the dialog would.
 */
async function catchPrint(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.print = () => {
      const sheet = document.querySelector('.credentials-sheet');
      (window as unknown as { printed: unknown }).printed = {
        title: document.title,
        printing: document.documentElement.classList.contains('printing-credentials'),
        hidden: sheet?.getAttribute('aria-hidden'),
        strips: [...(sheet?.querySelectorAll('article') ?? [])].map((strip) => strip.textContent),
      };
      window.dispatchEvent(new Event('afterprint'));
    };
  });
}

/** `count` lines of new students, `alumno1@…` and on. */
function longList(count: number): string {
  return Array.from(
    { length: count },
    (_, n) => `Alumno Nuevo ${n + 1};alumno${n + 1}@tutoria.test`,
  ).join('\n');
}

// «Alta de varios alumnos» of Users (ficha 10, step 5.2h) with the simulated data
test.describe('alta de varios alumnos', () => {
  test.beforeEach(async ({ page }) => {
    await startAs(page, USERS.admin);
  });

  test('accesibilidad: el diálogo en sus tres fases, en cada ancho', A11Y, async ({ page }) => {
    test.slow();
    await openUsers(page);
    for (const { name, width, height } of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      const dialog = await openDialog(page);
      await expectNoAxeViolations(page, `pegar la lista, ${name}`);
      await review(dialog, PASTED_LIST);
      await expect(dialog.getByRole('region', { name: 'No se crean' })).toBeVisible();
      await expectNoAxeViolations(page, `revisión, ${name}`);
      await expectNoPageScroll(page, `revisión, ${name}`, { vertical: false });
      // A list of its own on each width: the accounts of the one before already exist
      await dialog.getByRole('button', { name: 'Volver a la lista' }).click();
      await review(dialog, `Prueba ${name};prueba.${width}@tutoria.test`);
      await dialog.getByRole('button', { name: 'Crear 1 cuenta' }).click();
      await expect(dialog.getByRole('list', { name: 'Cuentas creadas' })).toBeVisible();
      await expectNoAxeViolations(page, `resultado, ${name}`);

      await dialog.getByRole('button', { name: 'Cerrar' }).click();
      const confirm = page.getByRole('dialog', { name: '¿Cerrar sin guardar las contraseñas?' });
      await confirm.getByRole('button', { name: 'Cerrar sin guardarlas' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });

  test('revisa la lista, crea y matricula, descarga e imprime, y la alumna entra', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openUsers(page);
    const dialog = await openDialog(page);
    await review(dialog, PASTED_LIST);

    await expect(dialog.getByRole('status')).toHaveText(
      /Se crean 2 cuentas de alumno\s·\s4 líneas se quedan fuera/,
    );
    const skipped = dialog.getByRole('region', { name: 'No se crean' }).getByRole('listitem');
    await expect(skipped).toHaveText([
      /Línea 1 · Sin un correo válido/,
      /lucia\.martin@tutoria\.test.*Línea 4 · Ya tiene una cuenta/,
      /raul\.medina@tutoria\.test.*Línea 5 · Tiene una cuenta desactivada: actívala en la lista/,
      /pablo\.ruiz@tutoria\.test.*Línea 6 · Repetido en la lista/,
    ]);
    await expect(
      dialog.getByRole('region', { name: 'Se crean', exact: true }).getByRole('listitem'),
    ).toHaveText(CREATED.map(({ name, email }) => new RegExp(`${name}\\s*${email}`)));

    await chooseClass(page, dialog);
    await dialog.getByRole('button', { name: 'Crear 2 cuentas' }).click();
    await expect(dialog.getByRole('status')).toHaveText(
      /2 cuentas creadas y matriculadas en 1\.º DAW A · \d{4}\/\d{2}/,
    );
    const accounts = dialog.getByRole('list', { name: 'Cuentas creadas' }).getByRole('listitem');
    await expect(accounts).toHaveCount(2);
    const password = (await accounts.first().locator('code').textContent()) ?? '';
    expect(password).not.toBe('');

    // Closing before saving the passwords asks first
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    const confirm = page.getByRole('dialog', { name: '¿Cerrar sin guardar las contraseñas?' });
    await confirm.getByRole('button', { name: 'Cancelar' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(dialog).toBeVisible();

    const downloading = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Descargar CSV' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(
      new RegExp(`${FILES_TITLE.source.slice(1, -1)}\\.csv$`),
    );
    const csv = await readFile(await download.path(), 'utf8');
    // As Excel opens it in Spanish: with a BOM and «;» between the columns
    expect(csv.startsWith('\uFEFFNombre;Correo;Contraseña')).toBe(true);
    expect(csv).toContain(`Ana García López;ana.garcia@tutoria.test;${password}`);

    await catchPrint(page);
    const title = await page.title();
    await dialog.getByRole('button', { name: 'Imprimir las tiras' }).click();
    const printed = await page.evaluate(() => (window as unknown as { printed: unknown }).printed);
    expect(printed).toMatchObject({ printing: true, hidden: 'true' });
    const { title: printTitle, strips } = printed as { title: string; strips: string[] };
    expect(printTitle).toMatch(FILES_TITLE);
    expect(strips).toHaveLength(2);
    expect(strips[0]).toContain(`Contraseña: ${password}`);
    expect(strips[0]).toContain('Entra en: http');
    // When the print dialog closes, the page is as it was
    await expect(page).toHaveTitle(title);
    await expect(page.locator('.credentials-sheet')).toHaveCount(0);

    // Saved: closing does not ask, and the list reloads with them and their class
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('searchbox', { name: 'Buscar por nombre o correo' }).fill('ana.garcia');
    await expect(accountRow(page, CREATED[0].name)).toContainText('1.º DAW A');

    await signOut(page);
    await signInAs(page, CREATED[0].email, password);
    // A new account chooses its own password first (7.4i3)
    await chooseOwnPassword(page, password);
    await expect(page).toHaveURL(APP_PATHS.student.catalog);
    await expect(page.getByRole('dialog', { name: 'Antes de empezar: tus datos' })).toBeVisible();
  });

  test('matricula a quien ya tenía cuenta sin crear otra, y deja fuera a quien ya está en una clase del curso', async ({
    page,
  }) => {
    await openUsers(page);
    const dialog = await openDialog(page);
    await review(
      dialog,
      [
        'Nora Prieto Gil;nora.prieto@tutoria.test',
        // Marina has an account and is in no class this year
        'Marina Vidal Soto;marina.vidal@tutoria.test',
        // Lucía is in 1.º DAW A already
        'Lucía Martín Gómez;lucia.martin@tutoria.test',
      ].join('\n'),
    );
    await dialog.getByRole('combobox', { name: 'Matricular en una clase' }).click();
    await page.getByRole('option', { name: '1.º DAM B · 2026/27', exact: true }).click();

    await expect(dialog.getByText('Se crea 1 cuenta de alumno')).toBeVisible();
    await expect(dialog.getByText('1 se matricula con su cuenta')).toBeVisible();
    await expect(dialog.getByText('1 línea se queda fuera')).toBeVisible();
    const enrolled = dialog.getByRole('region', { name: 'Se matriculan con su cuenta' });
    await expect(enrolled).toContainText('Marina Vidal Soto');
    const left = dialog.getByRole('region', { name: 'No se crean' });
    await expect(left).toContainText('Lucía Martín Gómez');
    await expect(left).toContainText('Ya está en 1.º DAW A · 2026/27');

    await dialog.getByRole('button', { name: 'Crear 1 cuenta y matricular a 1' }).click();
    await expect(
      dialog.getByText('1 cuenta creada y matriculada en 1.º DAM B · 2026/27'),
    ).toBeVisible();
    await expect(
      dialog.getByText('1 alumno que ya tenía cuenta, matriculado en 1.º DAM B · 2026/27'),
    ).toBeVisible();
    // Marina keeps her password: only the new account gets one to hand over
    await expect(dialog.getByRole('list', { name: 'Cuentas creadas' })).toContainText(
      'nora.prieto@tutoria.test',
    );
    await expect(dialog.getByRole('list', { name: 'Cuentas creadas' })).not.toContainText(
      'marina.vidal@tutoria.test',
    );

    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await page
      .getByRole('dialog', { name: '¿Cerrar sin guardar las contraseñas?' })
      .getByRole('button', { name: 'Cerrar sin guardarlas' })
      .click();

    // In Grupos both are in 1.º DAM B, and Lucía has not moved
    await page.goto(groupsUrl(CLASSES.dam));
    await expect(rosterTable(page).getByRole('rowheader').first()).toBeVisible();
    await expect(studentRow(page, 'Nora Prieto Gil')).toBeVisible();
    await expect(studentRow(page, 'Marina Vidal Soto')).toBeVisible();
    await expect(studentRow(page, 'Lucía Martín Gómez')).toHaveCount(0);
  });

  test('con la red cortada en una tanda, «Reintentar los que faltan» las crea', async ({
    page,
  }) => {
    await openUsers(page);
    await failNextRequest(page, 'Sin conexión', 'El alta de varios alumnos');
    const dialog = await openDialog(page);
    // More than a part of 25: the first one fails
    await review(dialog, longList(30));
    await dialog.getByRole('button', { name: 'Crear 30 cuentas' }).click();

    const alert = dialog.getByRole('alert');
    await expect(alert).toContainText('Faltan 30 por crear.');
    await alert.getByRole('button', { name: 'Reintentar los que faltan' }).click();
    await expect(dialog.getByRole('status')).toHaveText(/30 cuentas creadas/);
    await expect(
      dialog.getByRole('list', { name: 'Cuentas creadas' }).getByRole('listitem'),
    ).toHaveCount(30);
    await expect(dialog.getByRole('alert')).toHaveCount(0);
  });

  test('«Nuevo usuario» no cambia de ancho al tocar el ojo con la contraseña vacía', async ({
    page,
  }) => {
    await openUsers(page);
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo usuario' });
    const before = (await dialog.boundingBox())?.width;
    await dialog.getByRole('button', { name: 'Mostrar la contraseña' }).click();
    await expect(dialog.getByRole('button', { name: 'Ocultar la contraseña' })).toBeVisible();
    expect((await dialog.boundingBox())?.width).toBe(before);
    // With an error under the field too: the dialogs with a form keep their width (5.2h)
    await dialog.getByRole('button', { name: 'Crear la cuenta' }).click();
    await expect(dialog.getByText('Escribe o genera una contraseña')).toBeVisible();
    expect((await dialog.boundingBox())?.width).toBe(before);
  });
});
