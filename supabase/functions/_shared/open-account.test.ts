import { assertEquals } from '@std/assert';

import { isOpenAccount } from './open-account.ts';

Deno.test('an account is open when active and with its own password (D-151)', () => {
  assertEquals(isOpenAccount({ status: 'active', must_change_password: false }), true);
  assertEquals(isOpenAccount({ status: 'active', must_change_password: true }), false);
  assertEquals(isOpenAccount({ status: 'disabled', must_change_password: false }), false);
});
