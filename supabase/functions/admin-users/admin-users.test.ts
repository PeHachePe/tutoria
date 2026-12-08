import { assertEquals } from '@std/assert';

import {
  MAX_CREATE_BATCH,
  MAX_DISABLE_BATCH,
  type UserLinks,
} from '../../../src/app/data/admin/user-rules.ts';
import {
  type AdminUsersStore,
  createAdminUsersHandler,
  EMAIL_EXISTS,
  MAX_ADMIN_BODY_BYTES,
  PasswordRejectedError,
  type ProfileChanges,
  type UserRow,
} from './admin-users.ts';

const ADMIN_ID = '10000000-0000-4000-8000-000000000001';
const TEACHER_ID = '10000000-0000-4000-8000-000000000002';
const STUDENT_ID = '10000000-0000-4000-8000-000000000011';
const OTHER_STUDENT_ID = '10000000-0000-4000-8000-000000000012';
const NEW_ID = '10000000-0000-4000-8000-000000000099';
const MISSING_ID = '10000000-0000-4000-8000-000000000098';
const PASSWORD = 'contraseña segura';

function row(id: string, name: string, role: UserRow['role']): UserRow {
  return {
    id,
    name,
    email: `${name.toLowerCase()}@tutoria.test`,
    role,
    status: 'active',
    privacy_notice_seen_at: null,
    must_change_password: false,
    created_at: '2026-09-01T08:00:00+00:00',
    updated_at: '2026-09-01T08:00:00+00:00',
  };
}

/** The administration signs in with `token-admin`, and Marta with `token-marta`. */
class FakeStore implements AdminUsersStore {
  readonly rows = new Map<string, UserRow>([
    [ADMIN_ID, row(ADMIN_ID, 'Admin', 'admin')],
    [TEACHER_ID, row(TEACHER_ID, 'Marta', 'teacher')],
    [STUDENT_ID, row(STUDENT_ID, 'Lucia', 'student')],
    [OTHER_STUDENT_ID, row(OTHER_STUDENT_ID, 'Diego', 'student')],
  ]);
  readonly links = new Map<string, UserLinks>([
    [TEACHER_ID, { groups: 2, enrollments: 0, classes: 0 }],
  ]);
  readonly emails = new Set(['lucia@tutoria.test']);
  /** Every write, in order, to check what happened and in which order. */
  readonly calls: string[] = [];
  readonly passwords = new Map<string, string>();
  failProfile = false;
  /** Accounts created so far: the first is `NEW_ID`, the others follow it. */
  private created = 0;
  /** As Auth with a password past 72 bytes. */
  rejectPasswords = false;

  userOf(token: string) {
    const users: Record<string, string> = { 'token-admin': ADMIN_ID, 'token-marta': TEACHER_ID };
    return Promise.resolve(users[token] ?? null);
  }
  profileOf(userId: string) {
    return Promise.resolve(this.rows.get(userId) ?? null);
  }
  linksOf(userId: string) {
    return Promise.resolve(this.links.get(userId) ?? { groups: 0, enrollments: 0, classes: 0 });
  }
  createAccount(account: { email: string; password: string; name: string }) {
    if (this.emails.has(account.email)) return Promise.resolve(EMAIL_EXISTS);
    if (this.rejectPasswords) return Promise.reject(new PasswordRejectedError('too long'));
    this.calls.push(`create ${account.email}`);
    const id = this.created === 0 ? NEW_ID : NEW_ID.replace(/99$/, String(this.created + 10));
    this.created += 1;
    this.emails.add(account.email);
    this.passwords.set(id, account.password);
    // As the trigger `create_app_user`: always a student
    this.rows.set(id, { ...row(id, account.name, 'student'), email: account.email });
    return Promise.resolve(id);
  }
  deleteAccount(userId: string) {
    this.calls.push(`delete ${userId}`);
    this.rows.delete(userId);
    return Promise.resolve();
  }
  updateProfile(userId: string, changes: ProfileChanges) {
    if (this.failProfile) return Promise.reject(new Error('Database down'));
    // As `.single()` without the row
    if (!this.rows.has(userId)) return Promise.reject(new Error('No row'));
    this.calls.push(`profile ${JSON.stringify(changes)}`);
    const updated = { ...this.rows.get(userId)!, ...changes };
    this.rows.set(userId, updated);
    return Promise.resolve(updated);
  }
  setBan(_userId: string, banned: boolean) {
    this.calls.push(banned ? 'ban' : 'unban');
    return Promise.resolve();
  }
  setPassword(userId: string, password: string) {
    if (this.rejectPasswords) return Promise.reject(new PasswordRejectedError('too long'));
    this.calls.push('password');
    this.passwords.set(userId, password);
    return Promise.resolve();
  }
}

function setup() {
  const store = new FakeStore();
  return { store, handle: createAdminUsersHandler({ store }) };
}

function post(body: unknown, token: string | null = 'token-admin'): Request {
  return new Request('http://functions.test/admin-users', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const CREATE = {
  action: 'create',
  name: ' Clara ',
  email: ' Clara@Tutoria.test ',
  role: 'teacher',
  password: PASSWORD,
};

const update = (userId: string, changes: Record<string, unknown>) => ({
  action: 'update',
  userId,
  changes,
});

const disable = (...userIds: string[]) => ({ action: 'disable', userIds });

const student = (name: string, email = `${name.toLowerCase()}@tutoria.test`) => ({
  name,
  email,
  password: PASSWORD,
});
const createStudents = (...students: ReturnType<typeof student>[]) => ({
  action: 'create_students',
  students,
});

/** Runs `fn` without the errors the function logs on purpose. */
async function quietly<T>(fn: () => Promise<T>): Promise<T> {
  const { error } = console;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = error;
  }
}

Deno.test('the administration creates an account with its role and password', async () => {
  const { store, handle } = setup();

  const response = await handle(post(CREATE));

  assertEquals(response.status, 200);
  assertEquals(response.headers.get('Access-Control-Allow-Origin'), '*');
  const body = await response.json();
  assertEquals(body.id, NEW_ID);
  assertEquals(body.role, 'teacher');
  assertEquals(body.email, 'clara@tutoria.test');
  assertEquals(store.calls, [
    'create clara@tutoria.test',
    // Given by the administration: changed on the first sign-in (D-151)
    'profile {"name":"Clara","role":"teacher","must_change_password":true}',
  ]);
  assertEquals(body.must_change_password, true);
  assertEquals(store.passwords.get(NEW_ID), PASSWORD);
  assertEquals(JSON.stringify(body).includes(PASSWORD), false);
});

Deno.test('an email that already has an account is turned down', async () => {
  const { store, handle } = setup();

  const response = await handle(post({ ...CREATE, email: 'Lucia@tutoria.test' }));

  assertEquals(response.status, 409);
  assertEquals(store.calls, []);
});

Deno.test('if the role cannot be set, the new account goes away', async () => {
  const { store, handle } = setup();
  store.failProfile = true;

  const response = await quietly(() => handle(post(CREATE)));

  assertEquals(response.status, 500);
  assertEquals(store.calls, ['create clara@tutoria.test', `delete ${NEW_ID}`]);
  assertEquals(store.rows.has(NEW_ID), false);
});

Deno.test('the name, the role and the password change', async () => {
  const { store, handle } = setup();

  const response = await handle(
    post(update(STUDENT_ID, { name: 'Lucía', role: 'teacher', password: 'otra contraseña' })),
  );

  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals([body.name, body.role], ['Lucía', 'teacher']);
  // The mark goes after the password, whose change in Auth clears it (`password_changed`)
  assertEquals(store.calls, [
    'password',
    'profile {"name":"Lucía","role":"teacher","must_change_password":true}',
  ]);
  assertEquals(store.passwords.get(STUDENT_ID), 'otra contraseña');
  assertEquals(JSON.stringify(body).includes('otra contraseña'), false);
});

Deno.test('a password Auth turns down is invalid, and nothing else changes', async () => {
  const { store, handle } = setup();
  store.rejectPasswords = true;

  assertEquals((await handle(post(CREATE))).status, 400);
  const changes = { status: 'disabled', password: 'ñ'.repeat(40) };
  assertEquals((await handle(post(update(STUDENT_ID, changes)))).status, 400);
  assertEquals(store.calls, []);
});

Deno.test('a reset of the password alone only marks it to change on the next sign-in', async () => {
  const { store, handle } = setup();

  const response = await handle(post(update(STUDENT_ID, { password: 'otra contraseña' })));

  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals([body.name, body.must_change_password], ['Lucia', true]);
  assertEquals(store.calls, ['password', 'profile {"must_change_password":true}']);
});

Deno.test('the administration resetting its own password chose it: no mark', async () => {
  const { store, handle } = setup();

  const response = await handle(post(update(ADMIN_ID, { password: 'otra contraseña' })));

  assertEquals(response.status, 200);
  assertEquals((await response.json()).must_change_password, false);
  assertEquals(store.calls, ['password']);
});

Deno.test(
  'an administration that has not changed the password it was given manages nobody',
  async () => {
    const { store, handle } = setup();
    store.rows.set(ADMIN_ID, { ...store.rows.get(ADMIN_ID)!, must_change_password: true });

    const response = await handle(post(CREATE));

    assertEquals(response.status, 403);
    assertEquals(store.calls, []);
  },
);

Deno.test('disabling closes the data first and then bans; activating, the other way', async () => {
  const { store, handle } = setup();

  assertEquals((await handle(post(update(STUDENT_ID, { status: 'disabled' })))).status, 200);
  assertEquals(store.calls, ['profile {"status":"disabled"}', 'ban']);

  store.calls.length = 0;
  assertEquals((await handle(post(update(STUDENT_ID, { status: 'active' })))).status, 200);
  assertEquals(store.calls, ['unban', 'profile {"status":"active"}']);
});

Deno.test('the same status again does not touch the ban', async () => {
  const { store, handle } = setup();

  assertEquals((await handle(post(update(STUDENT_ID, { status: 'active' })))).status, 200);
  assertEquals(store.calls, ['profile {"status":"active"}']);
});

Deno.test('several accounts are disabled at once, each as one alone', async () => {
  const { store, handle } = setup();

  const response = await handle(post(disable(STUDENT_ID, OTHER_STUDENT_ID)));

  assertEquals(response.status, 200);
  assertEquals(await response.json(), { disabled: [STUDENT_ID, OTHER_STUDENT_ID], failed: [] });
  assertEquals(store.calls, [
    'profile {"status":"disabled"}',
    'ban',
    'profile {"status":"disabled"}',
    'ban',
  ]);
  assertEquals(store.rows.get(OTHER_STUDENT_ID)?.status, 'disabled');
});

Deno.test(
  'an account that cannot be disabled is left out, and the others are disabled',
  async () => {
    const { store, handle } = setup();
    store.rows.set(STUDENT_ID, { ...store.rows.get(STUDENT_ID)!, status: 'disabled' });
    let profiles = 0;
    const updateProfile = store.updateProfile.bind(store);
    // The second write fails: that of the teacher, after the student
    store.updateProfile = (userId, changes) =>
      ++profiles === 2
        ? Promise.reject(new Error('Database down'))
        : updateProfile(userId, changes);

    const response = await quietly(() =>
      handle(post(disable(STUDENT_ID, ADMIN_ID, MISSING_ID, OTHER_STUDENT_ID, TEACHER_ID))),
    );

    // Already disabled, it is not touched again; the administration never disables itself
    assertEquals(await response.json(), {
      disabled: [STUDENT_ID, OTHER_STUDENT_ID],
      failed: [ADMIN_ID, MISSING_ID, TEACHER_ID],
    });
    assertEquals(store.calls, ['profile {"status":"disabled"}', 'ban']);
  },
);

Deno.test('the accounts of a list of students are created one after another', async () => {
  const { store, handle } = setup();

  const response = await handle(post(createStudents(student('Ana', ' Ana@Tutoria.test '))));

  assertEquals(response.status, 200);
  const result = await response.json();
  assertEquals(result.existing, []);
  assertEquals(result.failed, []);
  assertEquals(
    result.created.map(({ id, name, email, role }: UserRow) => ({ id, name, email, role })),
    [{ id: NEW_ID, name: 'Ana', email: 'ana@tutoria.test', role: 'student' }],
  );
  // The trigger makes the row of a student with its name: only the mark is written (D-151)
  assertEquals(store.calls, ['create ana@tutoria.test', 'profile {"must_change_password":true}']);
  assertEquals(result.created[0].must_change_password, true);
  assertEquals(store.passwords.get(NEW_ID), PASSWORD);
  assertEquals(JSON.stringify(result).includes(PASSWORD), false);
});

Deno.test(
  'an email with an account, or an account that fails, is told apart and the others go on',
  async () => {
    const { store, handle } = setup();
    const createAccount = store.createAccount.bind(store);
    store.createAccount = (account) =>
      account.email === 'rota@tutoria.test'
        ? Promise.reject(new Error('Auth down'))
        : createAccount(account);
    // The trigger made no row for Bea: her account goes away
    const createRow = store.createAccount.bind(store);
    store.createAccount = async (account) => {
      const id = await createRow(account);
      if (account.name === 'Bea') store.rows.delete(id);
      return id;
    };

    const response = await quietly(() =>
      handle(
        post(createStudents(student('Lucia'), student('Rota'), student('Bea'), student('Eva'))),
      ),
    );

    const result = await response.json();
    assertEquals(result.existing, ['lucia@tutoria.test']);
    assertEquals(result.failed, ['rota@tutoria.test', 'bea@tutoria.test']);
    assertEquals(
      result.created.map(({ name }: UserRow) => name),
      ['Eva'],
    );
    assertEquals(store.calls, [
      'create bea@tutoria.test',
      `delete ${NEW_ID}`,
      'create eva@tutoria.test',
      'profile {"must_change_password":true}',
    ]);
  },
);

Deno.test('an account left halfway that cannot be removed is only logged', async () => {
  const { store, handle } = setup();
  store.failProfile = true;
  store.deleteAccount = () => Promise.reject(new Error('Auth down'));

  const response = await quietly(() => handle(post(createStudents(student('Ana')))));

  assertEquals(await response.json(), { created: [], existing: [], failed: ['ana@tutoria.test'] });
});

Deno.test('each change the rules forbid is a conflict that names it', async () => {
  const { store, handle } = setup();
  store.links.set(STUDENT_ID, { groups: 0, enrollments: 1, classes: 1 });
  // In a class of this year, in none of its groups (7.4e)
  store.links.set(OTHER_STUDENT_ID, { groups: 0, enrollments: 0, classes: 1 });
  const cases: [Record<string, unknown>, string][] = [
    [update(ADMIN_ID, { role: 'teacher' }), 'own_role'],
    [update(ADMIN_ID, { status: 'disabled' }), 'own_status'],
    [update(TEACHER_ID, { role: 'student' }), 'has_groups'],
    [update(STUDENT_ID, { role: 'teacher' }), 'has_enrollments'],
    [update(OTHER_STUDENT_ID, { role: 'teacher' }), 'has_classes'],
  ];

  for (const [body, problem] of cases) {
    const response = await handle(post(body));
    assertEquals(response.status, 409);
    assertEquals((await response.json()).message.includes(problem), true);
  }
  assertEquals(store.calls, []);
});

Deno.test('a user that does not exist is not found', async () => {
  const { handle } = setup();

  assertEquals((await handle(post(update(MISSING_ID, { name: 'Nadie' })))).status, 404);
});

Deno.test(
  'without a session, or without being an active administrator, nothing changes',
  async () => {
    const { store, handle } = setup();

    assertEquals((await handle(post(CREATE, null))).status, 401);
    assertEquals((await handle(post(CREATE, 'forged'))).status, 401);
    assertEquals((await handle(post(CREATE, 'token-marta'))).status, 403);
    store.rows.set(ADMIN_ID, { ...store.rows.get(ADMIN_ID)!, status: 'disabled' });
    assertEquals((await handle(post(CREATE))).status, 403);
    assertEquals(store.calls, []);
  },
);

Deno.test('a body that is not a request is invalid', async () => {
  const { store, handle } = setup();
  const bodies: unknown[] = [
    'not json',
    { action: 'delete', userId: STUDENT_ID },
    { ...CREATE, email: 'no es un correo' },
    { ...CREATE, name: '   ' },
    { ...CREATE, role: 'root' },
    { ...CREATE, password: 'corta' },
    { ...CREATE, password: 'a'.repeat(65) },
    update('no-es-un-uuid', { name: 'Lucía' }),
    update(STUDENT_ID, {}),
    update(STUDENT_ID, { status: 'gone' }),
    disable(),
    disable('no-es-un-uuid'),
    disable(STUDENT_ID, STUDENT_ID),
    disable(
      ...Array.from(
        { length: MAX_DISABLE_BATCH + 1 },
        (_, n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      ),
    ),
    createStudents(),
    createStudents(student('Ana', 'no es un correo')),
    createStudents({ ...student('Ana'), password: 'corta' }),
    createStudents(student('  ')),
    createStudents(student('Ana', 'ana@tutoria.test'), student('Otra', 'ANA@tutoria.test')),
    createStudents(
      ...Array.from({ length: MAX_CREATE_BATCH + 1 }, (_, n) => student(`Alumno${n}`)),
    ),
  ];

  for (const body of bodies) {
    assertEquals((await handle(post(body))).status, 400, JSON.stringify(body));
  }
  assertEquals(store.calls, []);
});

Deno.test('a body past the limit is not read', async () => {
  const { handle } = setup();

  const response = await handle(post({ ...CREATE, pad: 'x'.repeat(MAX_ADMIN_BODY_BYTES) }));

  assertEquals(response.status, 413);
});

Deno.test('the browser may ask before calling, and only POST changes users', async () => {
  const { handle } = setup();

  const options = await handle(
    new Request('http://functions.test/admin-users', { method: 'OPTIONS' }),
  );
  assertEquals(options.status, 204);
  assertEquals((await handle(new Request('http://functions.test/admin-users'))).status, 405);
});

Deno.test('a failure of the server is an unknown error, never a crash', async () => {
  const { store, handle } = setup();
  store.linksOf = () => Promise.reject(new Error('Database down'));

  assertEquals((await quietly(() => handle(post(update(STUDENT_ID, { name: 'L' }))))).status, 500);
});
