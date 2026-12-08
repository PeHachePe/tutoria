import type { MockTables } from '../mock-tables';
import { ATTEMPTS, EVENTS, INTERACTIONS } from './activity';
import { ASSIGNMENTS, CLASS_BLOCKS, EXERCISE_SUBJECTS, EXERCISES, TESTS } from './exercises';
import {
  HISTORY_ASSIGNMENTS,
  HISTORY_CLASS_BLOCKS,
  HISTORY_CLASS_MEMBERS,
  HISTORY_CLASSES,
  HISTORY_ENROLLMENTS,
  HISTORY_GROUPS,
  HISTORY_USERS,
} from './history';
import { SUBJECTS } from './subjects';
import { CLASS_MEMBERS, CLASSES, ENROLLMENTS, GROUPS, USERS } from './users';

/**
 * Change it whenever the fixtures change: the mock data saved in a browser with another version is
 * discarded and replaced with the new seed.
 */
export const SEED_VERSION = 27;

/**
 * The day the data describes: a Wednesday, with the deadline of topic 4 last Friday, the last class
 * work on Thursday, the next deadlines next week and the exam still ahead. The seed of the cloud
 * moves every date whole weeks so that this day falls just before a demo (`npm run seed -- --cloud`,
 * 7.2d).
 */
export const SEED_DAY = '2026-11-11';

/** The data both worlds share: the mock data starts from it and `npm run seed` turns it into SQL. */
export const SEED: MockTables = {
  // This year, then the five before it (history.ts)
  users: [...USERS, ...HISTORY_USERS],
  subjects: SUBJECTS,
  classes: [...CLASSES, ...HISTORY_CLASSES],
  classMembers: [...CLASS_MEMBERS, ...HISTORY_CLASS_MEMBERS],
  groups: [...GROUPS, ...HISTORY_GROUPS],
  enrollments: [...ENROLLMENTS, ...HISTORY_ENROLLMENTS],
  classBlocks: [...CLASS_BLOCKS, ...HISTORY_CLASS_BLOCKS],
  exercises: EXERCISES,
  exerciseSubjects: EXERCISE_SUBJECTS,
  tests: TESTS,
  assignments: [...ASSIGNMENTS, ...HISTORY_ASSIGNMENTS],
  attempts: ATTEMPTS,
  interactions: INTERACTIONS,
  events: EVENTS,
  // Nobody has talked with the tutor outside an exercise yet (7.4k)
  generalInteractions: {},
  passwords: {},
  // Nobody has seen the guided help yet: every account starts with its welcome (2.12)
  guideStates: {},
  // Nobody has saved preferences in their account: each one starts with those of the browser (7.4h2)
  preferences: {},
  // Nobody has asked for the deletion of their data (7.4e)
  dataDeletionRequests: {},
  // Nobody has reported a problem with the tutor (7.4k5)
  tutorReports: [],
  // Free plans only (D-053): when Flash-Lite is saturated (503 or no answer), other models of the
  // same API and key, each with its own quota, the cheap and fast ones first (7.4f, D-119): the
  // earlier Flash-Lite, measured with the battery, and then the Gemma models, slower, so they get
  // more time; the 26b before the 31b, which took 25 s or was saturated
  aiProvider: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-3.5-flash-lite',
    timeoutMs: 10_000,
    fallbacks: [
      { model: 'gemini-3.1-flash-lite', timeoutMs: 10_000 },
      { model: 'gemma-4-26b-a4b-it', timeoutMs: 30_000 },
      { model: 'gemma-4-31b-it', timeoutMs: 30_000 },
    ],
  },
};
