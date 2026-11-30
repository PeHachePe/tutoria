import { expect, type Page, test } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { WELCOME } from './panel';
import { MANUAL_PROFILES, type ManualProfileId } from './profiles';
import { doTask, firstLine, indexOf, type ManualTask, openAs } from './tasks';
import { captureGlobe } from './tour';

/**
 * `npm run manual` (7.0c, D-080): does every guided task of each profile from beginning to end, on
 * the simulated data and in Spanish, and keeps the texts of each globe with its screenshot in
 * tmp/manual, for scripts/manual.mjs to write the manuals of docs/manual. The tasks are those the
 * help panel lists, so a new one comes in by itself; one that no longer works makes it fail.
 */

const OUTPUT = join(process.cwd(), 'tmp', 'manual');
/** A shard does a dozen tasks, each in a few seconds. */
const SHARD_TIMEOUT_MS = 20 * 60_000;
/** A task that fails is done once more from scratch before giving up: the first load may be slow. */
const ATTEMPTS = 2;

const wanted = readWanted();
/** To fix a task without doing them all: MANUAL_TASKS=voice,submit (the manual is not written). */
const only = process.env['MANUAL_TASKS']?.split(',');

for (const profile of MANUAL_PROFILES.filter(({ id }) => wanted.includes(id))) {
  for (let shard = 0; shard < profile.shards; shard++) {
    test(`manual de ${profile.id} (${shard + 1} de ${profile.shards})`, async ({
      browser,
      baseURL,
    }) => {
      test.setTimeout(SHARD_TIMEOUT_MS);
      const open = (userId: string, home: string) => openAs(browser, baseURL!, userId, home);
      const index = await indexOf(profile, open);
      const folder = join(OUTPUT, profile.id);
      mkdirSync(folder, { recursive: true });
      if (shard === 0) {
        writeFileSync(join(folder, 'index.json'), JSON.stringify(index, null, 2));
      }

      const tasks = [
        { id: WELCOME } as ManualTask,
        ...index.tasks.filter((task) => !task.unavailable),
      ];
      const failures: string[] = [];
      const mine = tasks
        .filter(({ id }) => !only || only.includes(id))
        .filter((_, position) => position % profile.shards === shard);
      for (const { id: key, from } of mine) {
        for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
          try {
            await record(await open(profile.user, from ?? profile.home), key, folder);
            break;
          } catch (error) {
            if (attempt === ATTEMPTS) failures.push(`${key}: ${firstLine(error)}`);
          }
        }
      }
      expect(failures, `Tareas que no se completan:\n${failures.join('\n')}`).toEqual([]);
    });
  }
}

/** Does the task on a page of its own, keeping its globes and screenshots in `folder`. */
async function record(page: Page, key: string, folder: string): Promise<void> {
  const screenshot = (index: number) =>
    join(folder, `${key}-${String(index).padStart(2, '0')}.png`);
  try {
    const steps = await doTask(page, key, (_texts, index) => captureGlobe(page, screenshot(index)));
    const done = steps.map((step, index) => ({ ...step, image: basename(screenshot(index + 1)) }));
    writeFileSync(join(folder, `${key}.json`), JSON.stringify({ id: key, steps: done }, null, 2));
    // Done at the second attempt: the screenshot of the first failure no longer applies
    rmSync(join(folder, `${key}-error.png`), { force: true });
  } catch (error) {
    await page.screenshot({ path: join(folder, `${key}-error.png`) }).catch(() => undefined);
    throw error;
  } finally {
    await page.context().close();
  }
}

function readWanted(): readonly ManualProfileId[] {
  const raw = process.env['MANUAL_PROFILES'];
  if (!raw) {
    throw new Error('Lanza el manual con «npm run manual», no con Playwright directamente.');
  }
  return raw.split(',') as ManualProfileId[];
}
