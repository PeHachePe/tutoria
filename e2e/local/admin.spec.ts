import { expect, test } from '@playwright/test';

import { accountRow, openUsers, usersTable } from '../support/admin';
import { signInTeacherLocal } from '../support/local';

/** The account of the administration in the seed. */
const LOCAL_ADMIN = 'admin@tutoria.test';

/** Wide enough for the column of the groups, which shows from `md`. */
const TABLE_VIEWPORT = { width: 1280, height: 900 } as const;

// Users of the administration against local Supabase (row 5.1b): the groups come embedded from
// class_group and enrollment, through the RLS of the administration
test.describe('usuarios contra Supabase local', () => {
  test.use({ viewport: TABLE_VIEWPORT });

  test('la columna de grupos dice los que imparte cada docente y los de cada alumna', async ({
    page,
  }) => {
    // The administration gets the welcome of its guided help as the staff does (7.0b2)
    await signInTeacherLocal(page, LOCAL_ADMIN);
    await openUsers(page);
    await expect(usersTable(page).getByRole('columnheader', { name: 'Grupos' })).toBeVisible();

    const search = page.getByRole('searchbox', { name: 'Buscar por nombre o correo' });
    await search.fill('lucia.martin');
    await expect(accountRow(page, 'Lucía Martín Gómez')).toContainText('1.º DAW A');
    await search.fill('marta.ibanez');
    await expect(accountRow(page, 'Marta Ibáñez Soler')).toContainText('1.º DAW A');
    await search.fill('admin@');
    await expect(accountRow(page, 'Administración TutorIA')).toContainText('Sin grupos');
  });
});
