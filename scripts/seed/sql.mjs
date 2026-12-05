// Turns the mock fixtures into the SQL of supabase/seed.sql.

/**
 * Tables in foreign key order, with the fixture table that fills each one and its jsonb columns.
 * `app_user` rows already exist when inserted (the trigger on `auth.users` creates them), so its
 * insert updates them instead (D-018).
 */
export const SEED_TABLES = [
  { table: 'app_user', source: 'users', jsonb: [], conflictKey: 'id' },
  { table: 'subject', source: 'subjects', jsonb: ['translations'] },
  { table: 'school_class', source: 'classes', jsonb: [] },
  { table: 'class_member', source: 'classMembers', jsonb: [] },
  { table: 'class_group', source: 'groups', jsonb: [] },
  { table: 'enrollment', source: 'enrollments', jsonb: [] },
  { table: 'class_block', source: 'classBlocks', jsonb: ['translations'] },
  { table: 'exercise', source: 'exercises', jsonb: ['translations'] },
  { table: 'exercise_subject', source: 'exerciseSubjects', jsonb: [] },
  { table: 'test', source: 'tests', jsonb: ['input', 'expected_output'] },
  { table: 'exercise_assignment', source: 'assignments', jsonb: [] },
  { table: 'attempt', source: 'attempts', jsonb: [] },
  { table: 'tutor_interaction', source: 'interactions', jsonb: [] },
  { table: 'process_event', source: 'events', jsonb: ['detail'] },
];

/** `expectedOutput` → `expected_output`. */
export function toSnakeCase(key) {
  return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/**
 * SQL literal of a value. In a jsonb column every value is JSON, null included: an expected output
 * of `null` is the JSON value null, not a missing one.
 */
export function sqlLiteral(value, jsonb = false) {
  if (jsonb) {
    return `${quote(JSON.stringify(value))}::jsonb`;
  }
  if (value === null || value === undefined) {
    return 'null';
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (typeof value === 'string') {
    return quote(value);
  }
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
    // A text[] column, such as exercise.topics
    return value.length === 0 ? "'{}'::text[]" : `array[${value.map(quote).join(', ')}]::text[]`;
  }
  throw new TypeError(`Unexpected value for a non-jsonb column: ${JSON.stringify(value)}`);
}

/**
 * One multi-row insert, with the columns of every row in snake_case, in the order they first appear:
 * a column a row lacks, such as `channel` of a hint (7.4i1), is null in it. With a conflict key, the
 * rows that already exist get the values of the insert.
 */
export function insertStatement(table, rows, jsonbColumns = [], conflictKey = undefined) {
  if (rows.length === 0) {
    return `-- ${table}: no rows\n`;
  }
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const columns = keys.map(toSnakeCase);
  const values = rows.map(
    (row) =>
      `  (${keys.map((key, i) => (key in row ? sqlLiteral(row[key], jsonbColumns.includes(columns[i])) : 'null')).join(', ')})`,
  );
  const insert = `insert into ${table} (${columns.join(', ')}) values\n${values.join(',\n')}`;
  if (!conflictKey) {
    return `${insert};\n`;
  }
  const updates = columns
    .filter((column) => column !== conflictKey)
    .map((column) => `${column} = excluded.${column}`);
  return `${insert}\non conflict (${conflictKey}) do update set ${updates.join(', ')};\n`;
}

/** Supabase Auth reads these columns as text and fails on null, so they start empty. */
const EMPTY_AUTH_TOKENS = [
  'confirmation_token',
  'recovery_token',
  'email_change',
  'email_change_token_new',
];

/** A disabled user is banned until a date no school year reaches (2.10). */
export const BANNED_UNTIL = '2999-12-31T00:00:00Z';

/** The columns of `seed_user`, the accounts of the seed with their password in clear. */
export const SEED_USER_COLUMNS = ['id', 'email', 'name', 'status', 'created_at', 'password'];

/** The `ban` of an account by the status of `seed_user`. */
export const SEED_USER_BAN = `case when status = 'disabled' then ${sqlLiteral(BANNED_UNTIL)}::timestamptz end`;

/**
 * The rows of `seed_user`. The password is the test one of every account, or one for each account
 * when it is a function (the project in the cloud, step 3.1).
 */
export function seedUserRows(users, password) {
  const passwordOf = typeof password === 'function' ? password : () => password;
  return users
    .map((user) => {
      const { id, email, name, status, createdAt } = user;
      const row = [id, email, name, status, createdAt, passwordOf(user)];
      return `  (${row.map((value) => sqlLiteral(value)).join(', ')})`;
    })
    .join(',\n');
}

/**
 * The Supabase Auth accounts of `seed_user`, with their email already confirmed. Only the name goes
 * in the metadata: the user can edit it, so the role never does (step 2.1).
 */
export const ACCOUNT_INSERT = [
  '  insert into auth.users (instance_id, id, aud, role, email, encrypted_password,',
  '    email_confirmed_at, banned_until, raw_app_meta_data, raw_user_meta_data, created_at,',
  `    updated_at, ${EMPTY_AUTH_TOKENS.join(', ')})`,
  "  select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated',",
  "    email, extensions.crypt(password, extensions.gen_salt('bf')),",
  `    created_at::timestamptz, ${SEED_USER_BAN},`,
  `    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('name', name),`,
  `    created_at::timestamptz, created_at::timestamptz, ${EMPTY_AUTH_TOKENS.map(() => "''").join(', ')}`,
  '  from seed_user',
].join('\n');

/** The identity that email sign-in needs, for each new account of the `account` CTE. */
export const IDENTITY_INSERT = [
  'insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at,',
  '  updated_at)',
  "select id, id, id::text, 'email',",
  "  jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), created_at,",
  '  created_at',
  'from account',
].join('\n');

/**
 * The Supabase Auth accounts of the seed users, with their email already confirmed and the identity
 * that email sign-in needs, and the passwords of seedUserRows.
 */
export function authUsersStatement(users, password) {
  return [
    `with seed_user (${SEED_USER_COLUMNS.join(', ')}) as (values`,
    `${seedUserRows(users, password)}\n),`,
    'account as (',
    ACCOUNT_INSERT,
    '  returning id, email, created_at',
    ')',
    `${IDENTITY_INSERT};`,
    '',
  ].join('\n');
}

/**
 * The inserts of every table of the seed, in foreign key order. Everyone starts active, as in a
 * school: only an active student is enrolled (the trigger check_enrolled_student), and those who
 * finished are disabled once their history is in.
 */
export function seedDataStatements(seed) {
  const active = {
    ...seed,
    users: seed.users.map((user) => (user.status ? { ...user, status: 'active' } : user)),
  };
  const statements = SEED_TABLES.map(({ table, source, jsonb, conflictKey }) =>
    insertStatement(table, active[source], jsonb, conflictKey),
  );
  const disabled = seed.users.filter(({ status }) => status === 'disabled').map(({ id }) => id);
  const disabling =
    disabled.length > 0
      ? `update public.app_user set status = 'disabled' where id in (${disabled.map((id) => sqlLiteral(id)).join(', ')});\n`
      : '';
  return [...statements, disabling];
}

/** The whole seed.sql for a `MockTables` object, with the passwords of authUsersStatement. */
export function buildSeedSql(seed, password) {
  const setting = insertStatement(
    'app_setting',
    [{ key: 'ai_provider', value: seed.aiProvider }],
    ['value'],
  );
  return [
    '-- Generated by `npm run seed` from src/app/data/mock/fixtures: do not edit it by hand.',
    '-- The accounts of auth.users come first: their trigger creates each app_user, which its insert completes (D-018).',
    '',
    authUsersStatement(seed.users, password),
    ...seedDataStatements(seed),
    setting,
  ].join('\n');
}

function quote(text) {
  return `'${text.replaceAll("'", "''")}'`;
}
