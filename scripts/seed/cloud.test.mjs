import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildCloudSeedSql, createdAccountsQuery } from './cloud.mjs';
import { SEED_TABLES } from './sql.mjs';

const BATCH = '2026-12-01T10:00:00.000Z';

function seedOf(users) {
  const seed = Object.fromEntries(SEED_TABLES.map(({ source }) => [source, []]));
  seed.users = users;
  seed.subjects = [{ id: 's1', name: "Programación d'ordinadors" }];
  seed.aiProvider = { baseUrl: 'https://example.test', model: 'm' };
  return seed;
}

const SEED = seedOf([
  { id: 'u1', email: 'ana@tutoria.test', name: 'Ana', status: 'active', createdAt: 'd1' },
  { id: 'u2', email: 'raul@tutoria.test', name: 'Raúl', status: 'disabled', createdAt: 'd2' },
]);
const sql = buildCloudSeedSql(SEED, (user) => `secret-${user.id}`, BATCH);

/** Where a piece of the SQL starts, to check the order of the steps. */
function at(text) {
  const index = sql.indexOf(text);
  assert.ok(index >= 0, `Missing: ${text}`);
  return index;
}

describe('buildCloudSeedSql', () => {
  it('is a single statement, so it runs whole or not at all', () => {
    assert.match(sql, /^do \$seed\$$/m);
    assert.match(sql, /^end \$seed\$;\n$/m);
    assert.equal(sql.split('$seed$').length, 3);
  });

  it('refuses a seed that would close its quotes', () => {
    const seed = seedOf([{ id: 'u1', email: 'a@b', name: '$seed$', createdAt: 'd1' }]);
    assert.throws(() => buildCloudSeedSql(seed, () => 'p', BATCH), /\$seed\$/);
  });

  it('keeps a copy of the passwords where the API does not reach', () => {
    assert.match(sql, /create schema if not exists demo;/);
    assert.match(sql, /revoke all on schema demo from public, anon, authenticated;/);
    assert.match(sql, /create table if not exists demo\.seed_password \(/);
    assert.match(sql, /revoke all on table demo\.seed_password from public, anon, authenticated;/);
  });

  it('lists the seed accounts with their password in clear only inside the statement', () => {
    assert.match(sql, /create temp table seed_user \(.*\) on commit drop;/);
    assert.match(sql, /\('u1', 'ana@tutoria\.test', 'Ana', 'active', 'd1', 'secret-u1'\)/);
    assert.match(sql, /\('u2', 'raul@tutoria\.test', 'Raúl', 'disabled', 'd2', 'secret-u2'\)/);
  });

  it('empties every table of public but the settings, then deletes the accounts of the demo', () => {
    assert.match(
      sql,
      /from pg_tables\s+where schemaname = 'public' and tablename <> 'app_setting'/,
    );
    assert.match(sql, /restart identity cascade/);
    assert.match(
      sql,
      /delete from auth\.users where id not in \(select id::uuid from seed_user\);/,
    );
    // Their rows in public are gone by then, whatever their foreign keys say
    assert.ok(at('truncate table') < at('delete from auth.users'));
  });

  it('creates only the missing accounts, with the password of the list, and marks them', () => {
    assert.match(
      sql,
      /on conflict \(id\) do nothing\n\s+returning id, email, created_at, encrypted_password/,
    );
    assert.match(sql, /insert into auth\.identities/);
    assert.match(sql, /select id, encrypted_password, '2026-12-01T10:00:00\.000Z' from account;/);
  });

  it('keeps the password of the accounts that existed and brings back the copy in each reset', () => {
    assert.match(
      sql,
      /insert into demo\.seed_password \(user_id, encrypted_password\)[\s\S]*on conflict \(user_id\) do nothing;/,
    );
    assert.match(sql, /set encrypted_password = copy\.encrypted_password,/);
    assert.match(sql, /raw_user_meta_data = jsonb_build_object\('name', seed_user\.name\),/);
    assert.match(sql, /banned_until = case when status = 'disabled' then/);
  });

  it('then loads the data of the seed, as the local one', () => {
    assert.ok(at('update auth.users') < at('insert into app_user'));
    assert.ok(at('insert into app_user') < at('insert into subject'));
    assert.match(sql, /'Programación d''ordinadors'/);
    assert.match(sql, /update public\.app_user set status = 'disabled' where id in \('u2'\);/);
  });

  it('keeps the AI provider of the project, which may have changed for the demo', () => {
    assert.match(
      sql,
      /insert into app_setting \(key, value\) values\n  \('ai_provider', .*\)\non conflict \(key\) do nothing;/,
    );
  });
});

describe('createdAccountsQuery', () => {
  it('lists the accounts of a batch that can sign in', () => {
    const query = createdAccountsQuery(BATCH);
    assert.match(query, /created_batch = '2026-12-01T10:00:00\.000Z'/);
    assert.match(query, /banned_until is null/);
    assert.doesNotMatch(query, /\n/);
  });
});
