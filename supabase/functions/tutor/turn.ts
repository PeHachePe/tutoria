import { z } from 'zod';

import { outputsEqual } from '../../../src/app/data/code-runner/run-result.ts';
import {
  type AnsweredBy,
  elusionReaction,
  type HintLevel,
  MAX_RESULTS_LENGTH,
  MAX_SESSION_TRANSCRIPT_LENGTH,
  SESSION_TURNS,
  TUTOR_CALLS_PER_DAY,
  TUTOR_CALLS_PER_MINUTE,
  type TutorEvent,
} from '../../../src/app/data/tutor/tutor-contract.ts';
import {
  MAX_TOOL_CALLS,
  type ToolCall,
  toolCallsOf,
  type TutorToolDefinition,
  TUTOR_TOOLS,
} from '../../../src/app/data/tutor/tutor-tools.ts';
import { json } from '../_shared/http.ts';
import type { ModelAnswer } from './model-answer.ts';

// What every turn of the tutor shares, about an attempt or in the general conversation (7.4k2)

// The limits of the turns live in the contract, which the app reads too (getTutorQuota, 7.4k4),
// and so does the room for the data of the queries, which a report carries (7.4k5)
export { MAX_RESULTS_LENGTH, TUTOR_CALLS_PER_DAY, TUTOR_CALLS_PER_MINUTE };

/** Far above the 500 characters of the chat: room for a spoken question (6.1). */
export const MAX_MESSAGE_LENGTH = 2_000;

/**
 * Calls to the model a teacher may make in a minute (D-063), counted with the requests of the staff:
 * trying an exercise as a student (4.3e, D-061) and their mascot (7.4o2, D-175) share it, as the
 * quota of the provider is one. As many as a student.
 */
export const STAFF_TUTOR_CALLS_PER_MINUTE = TUTOR_CALLS_PER_MINUTE;

/**
 * And in a day: a teacher tries many exercises and asks about whole classes, so several times what a
 * student may ask, but not the quota of the day of the whole project from one account (D-063).
 */
export const STAFF_TUTOR_CALLS_PER_DAY = 200;

/**
 * A conversation outside the exercises has no hints: its answers go at the first level, which the
 * app ignores (7.4k2).
 */
export const CONVERSATION_HINT_LEVEL = 1;

/**
 * The latest turns of a conversation kept only in the tab, which the app sends with each question
 * (D-140): the student's when they chose not to keep it, and always the teacher's (D-174).
 */
export function sessionSchema() {
  return z
    .array(
      z
        .object({
          studentMessage: z.string().max(MAX_MESSAGE_LENGTH),
          transcript: z.string().max(MAX_SESSION_TRANSCRIPT_LENGTH),
          elusion: z.boolean(),
        })
        .strict(),
    )
    .max(SESSION_TURNS);
}

/**
 * Asked for the solution, the next joke of a conversation outside the exercises, whatever the model
 * chose (2.5): its turns say which ones it already made.
 */
export function withElusionJoke(
  answer: ModelAnswer,
  previous: readonly { readonly elusion: boolean }[] = [],
): ModelAnswer {
  return answer.elusion ? { ...answer, reaction: elusionReaction(previous) } : answer;
}

/**
 * What the queries the model asked for gave, run by the app (2.5e): only the queries of the catalog
 * of the conversation, with their arguments, never a way to say anything else. In the general one,
 * those of the area (D-138); in the teacher's, theirs (7.4o2).
 */
export function resultsSchema(catalog: readonly TutorToolDefinition[] = TUTOR_TOOLS) {
  return z
    .array(
      z.object({
        name: z.string(),
        arguments: z.record(z.string(), z.unknown()),
        result: z.unknown(),
      }),
    )
    .min(1)
    .max(MAX_TOOL_CALLS)
    .refine((results) => JSON.stringify(results).length <= MAX_RESULTS_LENGTH)
    .refine(
      // A query of another catalog, with wrong arguments or twice is dropped, so they no longer match
      (results) =>
        toolCallsOf(
          Object.fromEntries(results.map((result) => [result.name, result.arguments])),
          'query',
          catalog,
        ).calls.length === results.length,
    );
}

/** The model needs data of the student first: the app reads them and asks again with them (2.5e). */
export function queryEvents(queries: readonly ToolCall[]): Response {
  return json(200, { events: [{ type: 'query', calls: queries }] });
}

/** Whether the results are those of the queries the request waited for, one by one. */
export function answersQueries(
  results: readonly { readonly name: string; readonly arguments: unknown }[],
  waited: readonly { readonly name: string; readonly arguments: unknown }[],
): boolean {
  return (
    results.length === waited.length &&
    waited.every(
      (call, index) =>
        results[index].name === call.name &&
        // As JSON, whatever the order of the keys: the database keeps them in its own
        outputsEqual(results[index].arguments, call.arguments),
    )
  );
}

/** An intervention the tutor did not make: only `done`, silent, and the app shows nothing. */
export const KEPT_QUIET: readonly TutorEvent[] = [
  { type: 'done', interactionId: null, silent: true },
];

/** The events of an answer, all at once; an intervention the tutor did not make is only `done`. */
export function eventsOf(
  answer: ModelAnswer | null,
  hintLevel: HintLevel,
  interactionId: string | null,
  answeredBy: AnsweredBy,
): TutorEvent[] {
  if (!answer) return [...KEPT_QUIET];
  const { emotion, intensity, reaction, message, elusion, actions } = answer;
  return [
    {
      type: 'meta',
      emotion,
      intensity,
      hintLevel,
      ...(reaction ? { reaction } : {}),
      elusion,
      ...(actions?.length ? { actions } : {}),
    },
    { type: 'delta', text: message },
    { type: 'done', interactionId, silent: false, answeredBy },
  ];
}
