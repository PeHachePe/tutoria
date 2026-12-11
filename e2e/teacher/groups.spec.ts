import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

import { APP_PATHS } from '../../src/app/core/app-paths';
import { chooseOwnPassword, openUsers } from '../support/admin';
import { A11Y, expectNoAxeViolations } from '../support/axe';
import {
  chooseOption,
  CLASSES,
  confirmEnroll,
  DAW_LABEL,
  enrollmentBox,
  groupsUrl,
  openEnroll,
  openGroups,
  openMenuOf,
  rosterTable,
  searchAndChoose,
  studentRow,
} from '../support/groups';
import { expectNoPageScroll, VIEWPORTS } from '../support/layout';
import { startAs, switchUser, USERS } from '../support/session';

/** Students of 1.º DAW A this year in the seed. */
const DAW_STUDENTS = 24;

/** Active students without a class this year, whom «Sin clase este curso» offers. */
const WITHOUT_CLASS = 4;

/** The groups of 1.º DAW A, by the full name their boxes use. */
const BASIC = 'Programación básica';
const WEB = 'Desarrollo web en entorno cliente';

/** The menu of a group of 1.º DAW A, by its subject (and split). */
const groupMenu = (group: string) => `Acciones de 1.º DAW A · ${group}`;

/** Opens «Añadir asignatura» and returns its dialog. */
async function openSubjects(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Añadir asignatura' }).click();
  const dialog = page.getByRole('dialog', { name: /^Añadir asignaturas a / });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Chooses a subject in «Añadir asignaturas», for the whole class or as a split. */
async function pickSubject(dialog: Locator, subject: string, split = false): Promise<void> {
  await dialog
    .getByRole('list', { name: 'Asignaturas' })
    .getByRole('checkbox', { name: new RegExp(`^${subject}`) })
    .check();
  if (split) {
    await dialog
      .getByRole('list', { name: 'Elegidas' })
      .getByRole('radiogroup', { name: subject })
      .getByRole('radio', { name: 'Desdoble' })
      .click();
  }
}

/** «Añadir clase» with a name and a year, on to «Añadir asignaturas». */
async function addClass(
  page: Page,
  name: string,
  year: 'Este curso' | 'El que viene' = 'Este curso',
): Promise<Locator> {
  await page.getByRole('button', { name: 'Añadir clase' }).click();
  const dialog = page.getByRole('dialog', { name: 'Añadir una clase' });
  await dialog.getByRole('combobox', { name: 'Nombre' }).fill(name);
  await dialog.getByRole('radio', { name: new RegExp(`^${year}`) }).check();
  await dialog.getByRole('button', { name: /elegir asignaturas$/ }).click();
  await expect(dialog).toHaveCount(0);
  const subjects = page.getByRole('dialog', { name: /^Añadir asignaturas a / });
  await expect(subjects).toBeVisible();
  return subjects;
}

/** The checked boxes of a column of the roster: who is in that group. */
function checkedIn(page: Page, group: string): Locator {
  return rosterTable(page).getByRole('checkbox', {
    name: new RegExp(` está en ${group}$`),
    checked: true,
  });
}

// Groups and enrollment (ficha 11, steps 5.2b and 5.2d) with the simulated data
test.describe('grupos y matrícula', () => {
  test.describe('como Marta', () => {
    test.beforeEach(async ({ page }) => {
      await startAs(page, USERS.teacher);
    });

    test(
      'accesibilidad: la clase, sus menús y la confirmación de quitar, en cada ancho',
      A11Y,
      async ({ page }) => {
        test.slow();
        await openGroups(page);
        for (const { name, width, height } of VIEWPORTS) {
          await page.setViewportSize({ width, height });
          await expectNoAxeViolations(page, `una clase elegida, ${name}`);
          // The table scrolls inside its zone: the page never does, nor sideways on a phone (1.8)
          await expectNoPageScroll(page, `una clase elegida, ${name}`, { vertical: width > 375 });

          for (const [menu, state] of [
            [`Acciones de ${DAW_LABEL}`, 'menú de la clase'],
            [groupMenu(BASIC), 'menú de un grupo'],
            ['Acciones de Lucía Martín Gómez', 'menú de un alumno'],
            ['Exportar el alumnado', 'menú de exportar'],
          ] as const) {
            const opened = await openMenuOf(page, menu);
            if (state === 'menú de un grupo') {
              await expect(opened.getByRole('menuitem', { name: /^Eliminar/ })).toBeDisabled();
            }
            await expectNoAxeViolations(page, `${state}, ${name}`);
            await page.keyboard.press('Escape');
            await expect(opened).toHaveCount(0);
          }

          const menu = await openMenuOf(page, 'Acciones de Lucía Martín Gómez');
          await menu.getByRole('menuitem', { name: 'Quitar de la clase' }).click();
          const confirm = page.getByRole('dialog', { name: /^¿Quitar a Lucía Martín Gómez/ });
          await expect(confirm).toBeVisible();
          await expectNoAxeViolations(page, `confirmar quitar de la clase, ${name}`);
          await confirm.getByRole('button', { name: 'Cancelar' }).click();
          await expect(confirm).toHaveCount(0);
        }
      },
    );

    test(
      'accesibilidad: los diálogos de clase, asignaturas, grupo, duplicar y matrícula, en cada ancho',
      A11Y,
      async ({ page }) => {
        test.slow();
        await openGroups(page);
        for (const { name, width, height } of VIEWPORTS) {
          await page.setViewportSize({ width, height });

          // «Añadir una clase»: with an error, and joining one that exists
          await page.getByRole('button', { name: 'Añadir clase' }).click();
          const classDialog = page.getByRole('dialog', { name: 'Añadir una clase' });
          // The suggestions of the name open with the focus and cover the buttons: a click
          // outside them closes them, as a person would
          await classDialog.getByRole('heading', { name: 'Añadir una clase' }).click();
          await expect(page.getByRole('listbox')).toHaveCount(0);
          await classDialog.getByRole('button', { name: 'Crear y elegir asignaturas' }).click();
          await expect(classDialog.getByRole('combobox', { name: 'Nombre' })).toBeFocused();
          await expectNoAxeViolations(page, `añadir una clase con errores, ${name}`);
          await classDialog.getByRole('combobox', { name: 'Nombre' }).fill('1.º DAM B');
          await expect(classDialog.getByText(/^Esta clase ya existe \(la dan /)).toBeVisible();
          await classDialog.getByRole('heading', { name: 'Añadir una clase' }).click();
          await expect(page.getByRole('listbox')).toHaveCount(0);
          await expectNoAxeViolations(page, `uniéndose a una clase, ${name}`);
          await classDialog.getByRole('button', { name: 'Cancelar' }).click();
          await expect(classDialog).toHaveCount(0);

          // «Añadir asignaturas», with a split chosen
          const subjects = await openSubjects(page);
          await pickSubject(subjects, BASIC, true);
          await expectNoAxeViolations(page, `añadir asignaturas con un desdoble, ${name}`);
          await subjects.getByRole('button', { name: 'Cancelar' }).click();
          await expect(subjects).toHaveCount(0);

          // «Editar» a group
          const groupActions = await openMenuOf(page, groupMenu(BASIC));
          await groupActions.getByRole('menuitem', { name: 'Editar' }).click();
          const edit = page.getByRole('dialog', { name: `Editar ${DAW_LABEL} · ${BASIC}` });
          await expect(edit.getByRole('textbox', { name: 'Asignatura' })).toHaveValue(BASIC);
          await expectNoAxeViolations(page, `editar un grupo, ${name}`);
          await edit.getByRole('button', { name: 'Cancelar' }).click();
          await expect(edit).toHaveCount(0);

          // «Duplicar…»
          const classActions = await openMenuOf(page, `Acciones de ${DAW_LABEL}`);
          await classActions.getByRole('menuitem', { name: 'Duplicar…' }).click();
          const duplicate = page.getByRole('dialog', { name: `Duplicar ${DAW_LABEL}` });
          await expect(duplicate).toBeVisible();
          await expectNoAxeViolations(page, `duplicar, ${name}`);
          await duplicate.getByRole('button', { name: 'Cancelar' }).click();
          await expect(duplicate).toHaveCount(0);

          // The enrollment: with candidates, with results and chips, and without results
          const enroll = await openEnroll(page);
          await expect(
            enroll.getByRole('checkbox', { name: `Seleccionar todos (${WITHOUT_CLASS})` }),
          ).toBeVisible();
          await expectNoAxeViolations(page, `matrícula sin clase este curso, ${name}`);
          await searchAndChoose(enroll, 'marina', 'Marina Vidal Soto');
          await expect(enroll.getByRole('button', { name: 'Matricular (1)' })).toBeEnabled();
          await expectNoAxeViolations(page, `matrícula con resultados y elegidos, ${name}`);
          const search = enroll.getByRole('searchbox', {
            name: 'Buscar alumnos por nombre o correo',
          });
          await search.fill('nadie se llama así');
          await expect(enroll.getByText('Ningún alumno activo coincide.')).toBeVisible();
          await expectNoAxeViolations(page, `matrícula sin resultados, ${name}`);
          await enroll.getByRole('button', { name: 'Cancelar' }).click();
          await expect(enroll).toHaveCount(0);
        }
      },
    );

    test('la clase elegida sigue al recargar; cambiar de curso abre su primera clase', async ({
      page,
    }) => {
      await openGroups(page, groupsUrl(CLASSES.daw));
      await expect(page.getByRole('combobox', { name: 'Clase' })).toHaveText('1.º DAW A');
      await page.reload();
      await expect(page.getByRole('combobox', { name: 'Clase' })).toHaveText('1.º DAW A');
      await expect(rosterTable(page).getByRole('rowheader')).toHaveCount(DAW_STUDENTS);

      await chooseOption(page, 'Curso', '2025/26');
      await expect(page.getByRole('combobox', { name: 'Curso' })).toHaveText('2025/26');
      await expect.poll(() => new URL(page.url()).searchParams.get('clase')).not.toBe(CLASSES.daw);
      await expect(rosterTable(page)).toHaveAccessibleName(/2025\/26/);
    });

    test('el filtro sale con más de 10 alumnos y busca sin tildes', async ({ page }) => {
      await openGroups(page);
      const filter = page.getByRole('searchbox', { name: 'Filtrar alumnos' });
      await filter.fill('lucia');
      await expect(rosterTable(page).getByRole('rowheader')).toHaveText(['Lucía Martín Gómez']);
      await filter.fill('');
      await expect(rosterTable(page).getByRole('rowheader')).toHaveCount(DAW_STUDENTS);

      // A new class has nobody to filter
      const subjects = await addClass(page, '1.º ASIR A');
      await subjects.getByRole('button', { name: 'Cancelar' }).click();
      await expect(page.getByText('Aún no tiene asignaturas. Añade las tuyas.')).toBeVisible();
      await expect(page.getByRole('searchbox', { name: 'Filtrar alumnos' })).toHaveCount(0);
    });

    test('«De otra clase» matricula en un grupo a toda una clase, que sale como de otra clase', async ({
      page,
    }) => {
      await openGroups(page);
      const dialog = await openEnroll(page, groupMenu(BASIC));
      await dialog.getByRole('tab', { name: 'De otra clase' }).click();
      await dialog.getByRole('button', { name: 'Añadir los de 2.º DAW A · 2026/27' }).click();
      const chosen = /^Matricular \((\d+)\)$/;
      const button = dialog.getByRole('button', { name: chosen });
      await expect(button).toBeEnabled();
      const count = Number(chosen.exec((await button.textContent())?.trim() ?? '')?.[1]);
      expect(count).toBeGreaterThan(0);
      await confirmEnroll(dialog, count);

      await expect(page.getByText('Matrícula guardada')).toBeVisible();
      await expect(rosterTable(page).getByRole('rowheader')).toHaveCount(DAW_STUDENTS + count);
      const fromOther = rosterTable(page).getByRole('row').filter({ hasText: 'De 2.º DAW A' });
      await expect(fromOther).toHaveCount(count);
      await expect(
        fromOther.first().getByRole('checkbox', { name: new RegExp(` está en ${BASIC}$`) }),
      ).toBeChecked();
      await expect(
        fromOther.first().getByRole('checkbox', { name: new RegExp(` no está en ${WEB}$`) }),
      ).not.toBeChecked();
    });

    test('una casilla da de baja en un grupo sin sacar de la clase, con «Deshacer»', async ({
      page,
    }) => {
      await openGroups(page);
      const box = enrollmentBox(page, 'Lucía Martín Gómez', WEB);
      await box.uncheck();
      const notice = page.getByText(`Baja de Lucía Martín Gómez en ${WEB}`);
      await expect(notice).toBeVisible();
      await expect(studentRow(page, 'Lucía Martín Gómez')).toBeVisible();
      await expect(enrollmentBox(page, 'Lucía Martín Gómez', BASIC)).toBeChecked();
      await expect(
        rosterTable(page).getByRole('checkbox', { name: `Lucía Martín Gómez no está en ${WEB}` }),
      ).not.toBeChecked();

      await page.getByRole('button', { name: 'Deshacer' }).click();
      await expect(box).toBeChecked();
      await expect(checkedIn(page, WEB)).toHaveCount(DAW_STUDENTS);
    });

    test('quitar de la clase pregunta y la saca de todas sus asignaturas', async ({ page }) => {
      await openGroups(page);
      const menu = await openMenuOf(page, 'Acciones de Lucía Martín Gómez');
      await menu.getByRole('menuitem', { name: 'Quitar de la clase' }).click();
      const confirm = page.getByRole('dialog', { name: /^¿Quitar a Lucía Martín Gómez/ });
      await expect(confirm).toContainText('Su trabajo se conserva');
      await confirm.getByRole('button', { name: 'Quitar de la clase' }).click();

      await expect(page.getByText('Lucía Martín Gómez ya no está en la clase')).toBeVisible();
      await expect(studentRow(page, 'Lucía Martín Gómez')).toHaveCount(0);
      await expect(checkedIn(page, BASIC)).toHaveCount(DAW_STUDENTS - 1);
      await expect(checkedIn(page, WEB)).toHaveCount(DAW_STUDENTS - 1);
      // The focus is not lost: it goes to the panel of the students
      await expect(page.locator(':focus')).toHaveCount(1);
    });

    test('«Seleccionar todos» y «Pegar una lista» matriculan a muchos de una vez', async ({
      page,
    }) => {
      await openGroups(page);
      let dialog = await openEnroll(page);
      await dialog.getByRole('tab', { name: 'Pegar una lista' }).click();
      await dialog
        .getByRole('textbox', { name: 'Correos o nombres, uno por línea' })
        .fill('marina.vidal@tutoria.test\nClaudia Ferrer Ruiz\nnadie@tutoria.test');
      await dialog.getByRole('button', { name: 'Buscar en la lista' }).click();
      await expect(dialog.getByText(/nadie@tutoria\.test/)).toBeVisible();
      await confirmEnroll(dialog, 2);
      await expect(rosterTable(page).getByRole('rowheader')).toHaveCount(DAW_STUDENTS + 2);
      await expect(enrollmentBox(page, 'Marina Vidal Soto', BASIC)).toBeChecked();
      await expect(enrollmentBox(page, 'Claudia Ferrer Ruiz', WEB)).toBeChecked();

      dialog = await openEnroll(page);
      await dialog
        .getByRole('checkbox', { name: `Seleccionar todos (${WITHOUT_CLASS - 2})` })
        .check();
      await confirmEnroll(dialog, WITHOUT_CLASS - 2);
      await expect(rosterTable(page).getByRole('rowheader')).toHaveCount(
        DAW_STUDENTS + WITHOUT_CLASS,
      );
      // Into every group of the whole class, also Javier's, and not into the split
      await expect(checkedIn(page, BASIC)).toHaveCount(DAW_STUDENTS + WITHOUT_CLASS);
      await expect(checkedIn(page, WEB)).toHaveCount(DAW_STUDENTS + WITHOUT_CLASS);
    });

    test('un desdoble lleva «Desdoble 2» y su alumnado se elige aparte', async ({ page }) => {
      await openGroups(page);
      const subjects = await openSubjects(page);
      await pickSubject(subjects, BASIC, true);
      await expect(
        subjects.getByRole('list', { name: 'Elegidas' }).getByRole('textbox'),
      ).toHaveValue('Desdoble 2');
      await subjects.getByRole('button', { name: 'Añadir (1)' }).click();
      await expect(subjects).toHaveCount(0);
      await expect(page.getByText('Asignatura añadida')).toBeVisible();

      const split = `${BASIC} · Desdoble 2`;
      await expect(checkedIn(page, split)).toHaveCount(0);
      const dialog = await openEnroll(page, groupMenu(split));
      await expect(
        dialog.getByRole('tab', { name: 'De esta clase', selected: true }),
      ).toBeVisible();
      await dialog.getByRole('checkbox', { name: /^Lucía Martín Gómez/ }).check();
      await confirmEnroll(dialog, 1);
      await expect(enrollmentBox(page, 'Lucía Martín Gómez', split)).toBeChecked();
      await expect(checkedIn(page, split)).toHaveCount(1);
    });

    test('un desdoble creado antes que el grupo de toda la clase deja fuera a sus alumnos', async ({
      page,
    }) => {
      await openGroups(page);
      const subject = 'Lenguajes de marcas';
      let subjects = await addClass(page, '1.º DAW B');
      await pickSubject(subjects, subject, true);
      await subjects.getByRole('button', { name: 'Añadir (1)' }).click();
      await expect(subjects).toHaveCount(0);

      let dialog = await openEnroll(page);
      await dialog.getByRole('checkbox', { name: `Seleccionar todos (${WITHOUT_CLASS})` }).check();
      await confirmEnroll(dialog, WITHOUT_CLASS);
      dialog = await openEnroll(page, `Acciones de 1.º DAW B · ${subject} · Desdoble 1`);
      await dialog.getByRole('checkbox', { name: /^Marina Vidal Soto/ }).check();
      await confirmEnroll(dialog, 1);

      subjects = await openSubjects(page);
      await pickSubject(subjects, subject);
      await subjects.getByRole('button', { name: 'Añadir (1)' }).click();
      await expect(subjects).toHaveCount(0);
      await expect(checkedIn(page, subject)).toHaveCount(WITHOUT_CLASS - 1);
      await expect(
        rosterTable(page).getByRole('checkbox', {
          name: `Marina Vidal Soto no está en ${subject}`,
        }),
      ).not.toBeChecked();
    });

    test('las siglas de las asignaturas de la tabla son DAW y DIW, en español y en catalán', async ({
      page,
    }) => {
      await openGroups(page);
      const subjects = await addClass(page, '1.º DAW B');
      await pickSubject(subjects, 'Despliegue de aplicaciones web');
      await pickSubject(subjects, 'Diseño de interfaces web');
      await subjects.getByRole('button', { name: 'Añadir (2)' }).click();
      await expect(subjects).toHaveCount(0);

      const headers = rosterTable(page).getByRole('columnheader');
      await expect(headers.filter({ hasText: 'Despliegue de aplicaciones web' })).toContainText(
        'DAW',
      );
      await expect(headers.filter({ hasText: 'Diseño de interfaces web' })).toContainText('DIW');

      // The Catalan names drop «d'», which says nothing, so the initials stay the same
      await page.getByRole('button', { name: 'Cambiar el idioma' }).click();
      await page.getByRole('menuitemradio', { name: 'Català' }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
      const catalan = page.getByRole('table').getByRole('columnheader');
      await expect(catalan.filter({ hasText: "Desplegament d'aplicacions web" })).toContainText(
        'DAW',
      );
      await expect(catalan.filter({ hasText: "Disseny d'interfícies web" })).toContainText('DIW');
    });

    test('una clase de «El que viene» aparece en el desplegable «Curso»', async ({ page }) => {
      await openGroups(page);
      await expect(page.getByRole('combobox', { name: 'Curso' })).toHaveText('2026/27');
      const subjects = await addClass(page, '1.º DAW A', 'El que viene');
      await subjects.getByRole('button', { name: 'Cancelar' }).click();
      await expect(page.getByRole('combobox', { name: 'Curso' })).toHaveText('2027/28');
      await page.getByRole('combobox', { name: 'Curso' }).click();
      await expect(page.getByRole('option', { name: '2027/28' })).toBeVisible();
      await expect(page.getByRole('option', { name: '2026/27' })).toBeVisible();
    });

    test('«Descargar la lista (CSV)» tiene una fila por alumno', async ({ page }) => {
      await openGroups(page);
      const menu = await openMenuOf(page, 'Exportar el alumnado');
      const downloading = page.waitForEvent('download');
      await menu.getByRole('menuitem', { name: 'Descargar la lista (CSV)' }).click();
      const download = await downloading;
      expect(download.suggestedFilename()).toBe('1.º DAW A 2026-27.csv');
      const lines = (await readFile(await download.path(), 'utf8')).trim().split(/\r?\n/);
      expect(lines[0]).toMatch(/^\uFEFF?Nombre;Correo;En la clase;/);
      expect(lines).toHaveLength(DAW_STUDENTS + 1);
      expect(
        lines.some((line) => line.startsWith('Lucía Martín Gómez;lucia.martin@tutoria.test;Sí')),
      ).toBe(true);
    });
  });

  test('el e2e de la fase: la administración crea una alumna, Marta la matricula y ella ve su catálogo', async ({
    page,
  }) => {
    await startAs(page, USERS.admin);
    await openUsers(page);
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    const create = page.getByRole('dialog', { name: 'Nuevo usuario' });
    await create.getByRole('textbox', { name: 'Nombre y apellidos' }).fill('Irene Casas Prieto');
    await create.getByRole('textbox', { name: 'Correo' }).fill('irene.casas@tutoria.test');
    await create.getByRole('button', { name: 'Generar' }).click();
    const field = create.getByLabel('Contraseña', { exact: true });
    await expect(field).not.toHaveValue('');
    const password = await field.inputValue();
    await create.getByRole('button', { name: 'Crear la cuenta' }).click();
    await expect(create).toHaveCount(0);
    const student = (
      await page.evaluate(() =>
        (
          JSON.parse(localStorage.getItem('tutoria.mock-db') ?? '{}') as {
            tables: { users: { id: string; email: string }[] };
          }
        ).tables.users.find(({ email }) => email === 'irene.casas@tutoria.test'),
      )
    )?.id;
    expect(student).toBeTruthy();

    await switchUser(page, USERS.teacher);
    await openGroups(page);
    const dialog = await openEnroll(page);
    await searchAndChoose(dialog, 'irene cas', 'Irene Casas Prieto');
    await confirmEnroll(dialog, 1);
    await expect(enrollmentBox(page, 'Irene Casas Prieto', BASIC)).toBeChecked();

    await switchUser(page, student!);
    await page.goto(APP_PATHS.student.catalog);
    // A new account chooses its own password first (7.4i3)
    await chooseOwnPassword(page, password);
    await expect(
      page.getByRole('heading', { level: 2, name: /^Tema 1: Bucles y condicionales/ }),
    ).toBeVisible();
  });

  test('Javier se une a 1.º DAW A y su asignatura toma el alumnado, también el que matricula Marta', async ({
    page,
  }) => {
    await startAs(page, USERS.otherTeacher);
    await openGroups(page);
    await page.getByRole('button', { name: 'Añadir clase' }).click();
    const classDialog = page.getByRole('dialog', { name: 'Añadir una clase' });
    await classDialog.getByRole('combobox', { name: 'Nombre' }).fill('1.º DAW A');
    await expect(
      classDialog.getByText(/^Esta clase ya existe \(la dan .*Marta Ibáñez Soler/),
    ).toBeVisible();
    await classDialog.getByRole('button', { name: 'Unirme y elegir asignaturas' }).click();
    const subjects = page.getByRole('dialog', { name: `Añadir asignaturas a ${DAW_LABEL}` });
    await pickSubject(subjects, 'Bases de datos');
    await subjects.getByRole('button', { name: 'Añadir (1)' }).click();
    await expect(subjects).toHaveCount(0);
    await expect(page.getByRole('combobox', { name: 'Clase' })).toHaveText('1.º DAW A');
    await expect(checkedIn(page, 'Bases de datos')).toHaveCount(DAW_STUDENTS);

    await switchUser(page, USERS.teacher);
    await openGroups(page, groupsUrl(CLASSES.daw));
    const dialog = await openEnroll(page);
    await searchAndChoose(dialog, 'marina', 'Marina Vidal Soto');
    await confirmEnroll(dialog, 1);

    await switchUser(page, USERS.otherTeacher);
    await openGroups(page, groupsUrl(CLASSES.daw));
    await expect(enrollmentBox(page, 'Marina Vidal Soto', 'Bases de datos')).toBeChecked();
  });
});
