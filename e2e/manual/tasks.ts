import { type Browser, type Page, test } from '@playwright/test';

import { startAs } from '../support/session';
import { preparationFor } from './actions';
import { type PanelList, type PanelTask, readPanel, startFromPanel } from './panel';
import { MANUAL_PROFILES, type ManualProfile } from './profiles';
import { followTour, type GlobeTexts, NotPossibleYet } from './tour';

/**
 * What the manual (manual.spec.ts) and the e2e of every guided task (e2e/guide-tasks.spec.ts) share:
 * the tasks of a profile, as its help panel lists them, a page for its user and doing a task from
 * beginning to end (step 7.1c2).
 */

/** A task of the panel and, if it is not possible from the home of its profile, where it is. */
export interface ManualTask extends PanelTask {
  readonly from?: string;
}

/** What scripts/manual.mjs reads of each profile, besides the tasks done. */
export interface ManualIndex {
  /** The ids of its first steps, in their order. */
  readonly firstSteps: readonly string[];
  /** Its tasks, in the order of its panel, with the page where they start if not its home. */
  readonly tasks: readonly ManualTask[];
  /** The tasks of `sharesWith` it also has, which its manual links to. */
  readonly shared: readonly PanelTask[];
}

/** A desktop: the pieces of every width are in the manual with their tours. */
const VIEWPORT = { width: 1280, height: 800 };
/** The dev toolbar and the dev-only parts of a screen are not part of the app. */
const DEV_ONLY = 'app-dev-toolbar, [data-dev-only] { display: none !important; }';
const ACTION_TIMEOUT_MS = 10_000;
/** The first load of a page, with several browsers at once, takes longer. */
const LOAD_TIMEOUT_MS = 30_000;

/**
 * The tasks of a profile, as its panel lists them, and its first steps, read from the panel of a
 * newcomer. A profile that shares the tasks of another keeps its own and its first steps.
 */
export async function indexOf(
  profile: ManualProfile,
  open: (userId: string, home: string) => Promise<Page>,
): Promise<ManualIndex> {
  const read = async (userId: string, home: string) => {
    const page = await open(userId, home);
    try {
      return await readPanel(page);
    } finally {
      await page.context().close();
    }
  };
  const all = await withPlaces(await read(profile.user, profile.home));
  const newcomer =
    profile.newcomer === profile.user ? all : await read(profile.newcomer, profile.home);
  const firstSteps = newcomer.firstSteps.map((title) => {
    const task = all.tasks.find((candidate) => candidate.title === title);
    if (!task) throw new Error(`Primer paso sin tarea en el panel: «${title}».`);
    return task.id;
  });
  const other = MANUAL_PROFILES.find(({ id }) => id === profile.sharesWith);
  const sharedIds = other
    ? new Set((await read(other.user, other.home)).tasks.map(({ id }) => id))
    : new Set<string>();
  const isShared = (task: ManualTask) => sharedIds.has(task.id) && !firstSteps.includes(task.id);
  return {
    firstSteps,
    tasks: all.tasks.filter((task) => !isShared(task)),
    shared: all.tasks.filter(isShared),
  };

  /** The tasks not possible from home, possible from one of `alsoFrom`, start there. */
  async function withPlaces(
    list: PanelList,
  ): Promise<{ tasks: readonly ManualTask[] } & PanelList> {
    let tasks: readonly ManualTask[] = list.tasks;
    for (const page of profile.alsoFrom ?? []) {
      const there = await read(profile.user, page);
      tasks = tasks.map((task) => {
        const found = there.tasks.find(({ id }) => id === task.id);
        return task.unavailable && found && !found.unavailable ? { ...found, from: page } : task;
      });
    }
    return { ...list, tasks };
  }
}

/**
 * Does the task, or the welcome, from the help panel to its end, as the user would; `onGlobe` looks
 * at each globe on the way. A task stopped on an action not possible yet («Entregar» with failing
 * tests) is prepared and started again.
 */
export async function doTask(
  page: Page,
  key: string,
  onGlobe?: (texts: GlobeTexts, index: number) => Promise<void>,
): Promise<GlobeTexts[]> {
  await startFromPanel(page, key);
  try {
    return await followTour(page, onGlobe);
  } catch (error) {
    const prepare = error instanceof NotPossibleYet ? preparationFor(error.anchor) : undefined;
    if (!prepare) throw error;
    await prepare(page);
    await startFromPanel(page, key);
    return followTour(page, onGlobe);
  }
}

/** A page of its own for the user, on the simulated data, ready to open the help panel. */
export async function openAs(
  browser: Browser,
  baseURL: string,
  userId: string,
  home: string,
  { before }: { before?: (page: Page) => Promise<void> } = {},
): Promise<Page> {
  const { locale, timezoneId } = test.info().project.use;
  const context = await browser.newContext({
    baseURL,
    locale,
    timezoneId,
    viewport: VIEWPORT,
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
  // A click on a piece that never comes fails, instead of waiting for the whole shard
  context.setDefaultTimeout(ACTION_TIMEOUT_MS);
  await context.addInitScript((css) => {
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = css;
      document.head.append(style);
    });
  }, DEV_ONLY);
  const page = await context.newPage();
  await before?.(page);
  await startAs(page, userId);
  await page.goto(home);
  await page.locator('[data-guide="help"]').waitFor({ timeout: LOAD_TIMEOUT_MS });
  return page;
}

export function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  // Without the colours of Playwright's messages
  // eslint-disable-next-line no-control-regex
  return message.replace(/\u001b\[\d+m/g, '').split('\n')[0];
}
