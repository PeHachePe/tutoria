import { expect, type Locator, type Page } from '@playwright/test';

import type { ProcessEvent } from '../../src/app/data/process-event';

import { APP_PATHS, TEACHER_ALL_BLOCKS, TEACHER_PARAMS } from '../../src/app/core/app-paths';
import { DAW_WEB_FIRST_BLOCK, exerciseId } from '../../src/app/data/mock/fixtures/exercises';
import { fixtureId } from '../../src/app/data/mock/fixtures/fixture-id';
import { DAW_GROUP_ID, DAW_WEB_GROUP_ID } from '../../src/app/data/mock/fixtures/users';
import type { SeedVariant } from './session';

/** Marta's groups in the seed: both are 1.º DAW A, one per subject. */
export const GROUPS = {
  /** 1.º DAW A, Programación: the history of the seed, out of class. */
  basic: DAW_GROUP_ID,
  /** 1.º DAW A, Desarrollo web en entorno cliente: the one the live panel opens with. */
  web: DAW_WEB_GROUP_ID,
} as const;

/** Blocks of those groups, as the seed leaves them. */
export const BLOCKS = {
  /** «Tema 1: Validación de formularios» (web): three exercises, almost nobody started. */
  validation: fixtureId('block', DAW_WEB_FIRST_BLOCK),
  /** «Tema 2: URL y peticiones» (web), the next one. */
  requests: fixtureId('block', DAW_WEB_FIRST_BLOCK + 1),
  /** «Tema 2: Vectores» (programación). */
  vectors: fixtureId('block', 2),
} as const;

/** Attempts of the seed for the detail (ficha 07), each in the state its name says. */
export const ATTEMPTS = {
  /** Hugo, «Máximo de un vector» (Tema 2): fails two tests, a hint and a proactive message. */
  leftFailing: fixtureId('attempt', 12),
  /** Hugo, «Contar vocales en una cadena»: opened and nothing else, no runs. */
  noRuns: fixtureId('attempt', 14),
  /** Hugo, «Suma de los elementos de un vector»: submitted after hints, nine events. */
  solved: fixtureId('attempt', 11),
  /** Lucía, «Contar números pares» (Tema 1): the first of her two attempts, both submitted. */
  firstOfTwo: fixtureId('attempt', 1),
  /** Elena, of 1.º DAM B (Javier's class): not Marta's. */
  foreign: fixtureId('attempt', 179),
} as const;

/** Exercises of the bank in the seed (ficha 08), each in the state its name says. */
export const EXERCISES = {
  /** «Contar números pares» (Programación básica): Marta's, and 30 students started it. */
  started: exerciseId(1),
  /** «Construir una cadena de consulta» (Desarrollo web): Marta's, in a block, nobody started it. */
  unstarted: exerciseId(10),
  /** «Quitar los repetidos» (Programación avanzada): written by another teacher. */
  foreign: exerciseId(31),
} as const;

/** The bank of exercises with the given filters in its URL (`TEACHER_PARAMS`). */
export function bankUrl(
  filters: Partial<Record<keyof typeof TEACHER_PARAMS, string>> = {},
): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    query.set(TEACHER_PARAMS[name as keyof typeof TEACHER_PARAMS], value);
  }
  const search = query.toString();
  return search ? `${APP_PATHS.teacher.exercises}?${search}` : APP_PATHS.teacher.exercises;
}

/** The form of an exercise of the bank. */
export function exerciseUrl(exerciseId: string): string {
  return APP_PATHS.teacher.exercise(exerciseId);
}

/** The blocks of a group or, without it, of the one the screen opens with. */
export function blocksUrl(group?: string): string {
  return group
    ? `${APP_PATHS.teacher.blocks}?${TEACHER_PARAMS.group}=${group}`
    : APP_PATHS.teacher.blocks;
}

/** The history of a group and, optionally, a block. */
export function historyUrl(group?: string, block?: string): string {
  const query = new URLSearchParams();
  if (group) query.set(TEACHER_PARAMS.group, group);
  if (block) query.set(TEACHER_PARAMS.block, block);
  const search = query.toString();
  return search ? `${APP_PATHS.teacher.history}?${search}` : APP_PATHS.teacher.history;
}

/** The live panel of a group and, optionally, a block (or the whole group with `all`). */
export function liveUrl(group?: string, block?: string | 'all'): string {
  const query = new URLSearchParams();
  if (group) query.set(TEACHER_PARAMS.group, group);
  if (block) query.set(TEACHER_PARAMS.block, block === 'all' ? TEACHER_ALL_BLOCKS : block);
  const search = query.toString();
  return search ? `${APP_PATHS.teacher.live}?${search}` : APP_PATHS.teacher.live;
}

/** The detail of an attempt, as a direct link with no group nor block. */
export function attemptUrl(attemptId: string): string {
  return APP_PATHS.teacher.attempt(attemptId);
}

/** «A quién atender», the queue of the live panel. */
export function queue(page: Page): Locator {
  return page.getByRole('region', { name: /^A quién atender/ });
}

/**
 * The table of the students: a table where it fits (1440 px with the menu open) and a list of
 * cards where it does not.
 */
export function studentsTable(page: Page): Locator {
  return page.getByRole('table');
}

/** The tabs over the table («Todos», «Necesitan ayuda»…): links in a tab bar, each with its count. */
export function studentTabs(page: Page): Locator {
  return page.getByRole('tablist', { name: 'Filtrar el alumnado' });
}

/** One of those tabs, by its label without the count. */
export function studentTab(page: Page, label: string): Locator {
  return studentTabs(page).getByRole('tab', { name: new RegExp(`^\\s*${label}`) });
}

/** The name of the only student in the queue, once there is one. */
export async function queuedStudent(page: Page): Promise<string> {
  const link = queue(page).getByRole('link');
  await expect(link).toHaveCount(1);
  return (await link.textContent())?.trim() ?? '';
}

/** Waits until the live panel has loaded its group. */
export async function expectLiveLoaded(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: /^1\.º DAW A/ })).toBeVisible();
  await expect(page.getByText('Cargando la sesión…')).toHaveCount(0);
}

/**
 * Makes `Math.random` repeatable, so the class simulator picks the same students on every run: a
 * small seeded generator (mulberry32) in place of the browser's. Its state survives a reload, or
 * every page would pick the same student again. It must run before `page.goto()`.
 */
export async function repeatableRandom(page: Page, seed = 7): Promise<void> {
  await page.addInitScript((start) => {
    const key = 'e2e-random';
    let state = Number(sessionStorage.getItem(key) ?? start) >>> 0;
    Math.random = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      sessionStorage.setItem(key, String(state));
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }, seed);
}

/**
 * Opens the side menu at the width the page has now: a drawer on a phone, closed at first, and
 * already open on wider screens (D-020).
 */
export async function openMenu(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: 'Menú de navegación' });
  // Right after a resize the shell may still be switching between drawer and side menu
  await expect(async () => {
    if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
  }).toPass();
}

/** A minute, for the timestamps of the runs a seed variant adds. */
const MINUTE_MS = 60_000;

/** The ids of the events a variant adds start here, far from those of the seed. */
const FIRST_ADDED_EVENT = 900_000;

/**
 * The seed with `runs` more runs of an attempt, a minute apart after its last event, each failing
 * every test of its exercise: more failing tests than «Ahora» lists and an evolution wider than a
 * phone (ficha 07).
 */
export function failingRuns(attemptId: string, runs: number): SeedVariant {
  return (tables) => {
    const attempt = tables.attempts.find(({ id }) => id === attemptId);
    const assignment = tables.assignments.find(({ id }) => id === attempt?.assignmentId);
    const testIds = tables.tests
      .filter(({ exerciseId }) => exerciseId === assignment?.exerciseId)
      .map(({ id }) => id);
    const last = Math.max(
      ...tables.events
        .filter((event) => event.attemptId === attemptId)
        .map(({ timestamp }) => Date.parse(timestamp)),
    );
    const added = Array.from({ length: runs }, (_, index): ProcessEvent => ({
      id: fixtureId('event', FIRST_ADDED_EVENT + index),
      attemptId,
      type: 'run',
      timestamp: new Date(last + (index + 1) * MINUTE_MS).toISOString(),
      detail: { passed: 0, failed: testIds.length, failedTestIds: testIds },
    }));
    return { ...tables, events: [...tables.events, ...added] };
  };
}
