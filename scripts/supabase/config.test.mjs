// The limits that live in supabase/config.toml (docs/PLAN.md §2.10, «Límites», step 7.2b): no code
// reads them, so this test is what keeps them from going back by mistake.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const CONFIG = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'supabase', 'config.toml'),
  'utf8',
);

/** The lines of a `[section]` of the TOML, up to the next section. */
function sectionLines(section) {
  const lines = CONFIG.split(/\r?\n/);
  const start = lines.indexOf(`[${section}]`);
  assert.notEqual(start, -1, `config.toml has no [${section}]`);
  const end = lines.findIndex((line, index) => index > start && /^\[.+\]$/.test(line));
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

/** The value of `key` in `[section]`, as written. */
function valueOf(section, key) {
  const line = sectionLines(section).find((candidate) => candidate.startsWith(`${key} = `));
  assert.ok(line, `config.toml has no ${key} in [${section}]`);
  return line.slice(`${key} = `.length).trim();
}

describe('supabase/config.toml', () => {
  it('lets a whole school sign in through one IP: 150 sign-ins in 5 minutes', () => {
    assert.equal(valueOf('auth.rate_limit', 'sign_in_sign_ups'), '150');
  });

  it('keeps public sign-up closed and passwords of at least 8 characters', () => {
    assert.equal(valueOf('auth', 'enable_signup'), 'false');
    assert.equal(valueOf('auth', 'enable_anonymous_sign_ins'), 'false');
    assert.equal(valueOf('auth', 'minimum_password_length'), '8');
  });

  it('gives the functions no import_map, which the CLI no longer takes: they find deno.json', () => {
    assert.doesNotMatch(CONFIG, /^import_map\s*=/m);
  });
});
