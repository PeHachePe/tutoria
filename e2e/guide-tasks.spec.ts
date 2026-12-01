import { expect, test } from '@playwright/test';

import { WELCOME } from './manual/panel';
import { MANUAL_PROFILES } from './manual/profiles';
import { doTask, firstLine, indexOf, type ManualTask, openAs } from './manual/tasks';
import { fakeSpeech } from './support/speech';

/**
 * Every guided task of each profile, and its welcome, done from beginning to end as the manual does
 * them (e2e/manual), without its screenshots: `npm run manual` only runs at each delivery, and a
 * task that breaks in between has to fail in the e2e (step 7.1c2). The tasks are those the help
 * panel lists, so a new one comes in by itself.
 */

/** Tests each profile is split into, run in parallel: a few seconds per task. */
const SHARDS = { student: 4, teacher: 5, admin: 2 } as const;
const SHARD_TIMEOUT_MS = 5 * 60_000;

for (const profile of MANUAL_PROFILES) {
  const shards = SHARDS[profile.id];
  for (let shard = 0; shard < shards; shard++) {
    test(`tareas guiadas de ${profile.id} (${shard + 1} de ${shards})`, async ({
      browser,
      baseURL,
    }) => {
      test.setTimeout(SHARD_TIMEOUT_MS);
      // The voice of the tutor, faked: the headless browser of the e2e cannot speak
      const open = (userId: string, home: string) =>
        openAs(browser, baseURL!, userId, home, { before: (page) => fakeSpeech(page) });
      const { tasks } = await indexOf(profile, open);
      const all: ManualTask[] = [
        { id: WELCOME } as ManualTask,
        ...tasks.filter((task) => !task.unavailable),
      ];

      const failures: string[] = [];
      for (const { id, from } of all.filter((_, position) => position % shards === shard)) {
        const page = await open(profile.user, from ?? profile.home);
        try {
          expect((await doTask(page, id)).length, id).toBeGreaterThan(0);
        } catch (error) {
          failures.push(`${id}: ${firstLine(error)}`);
        } finally {
          await page.context().close();
        }
      }
      expect(failures, `Tareas que no se completan:\n${failures.join('\n')}`).toEqual([]);
    });
  }
}
