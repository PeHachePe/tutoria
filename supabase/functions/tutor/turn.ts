import { z } from 'zod';

import { outputsEqual } from '../../../src/app/data/code-runner/run-result.ts';
import type { HintLevel, TutorEvent } from '../../../src/app/data/tutor/tutor-contract.ts';
import {
  MAX_TOOL_CALLS,
  type ToolCall,
  toolCallsOf,
} from '../../../src/app/data/tutor/tutor-tools.ts';
import { json } from '../_shared/http.ts';
import type { ModelAnswer } from './model-answer.ts';

// What every turn of the tutor shares, about an attempt or in the general conversation (7.4k2)

/**
 * Turns of the tutor a user may ask for in a minute: it is what spends the quota and the money of
 * the provider. A student asks, reads and thinks, so a handful is plenty. A turn is counted before
 * the model is called (D-063), whatever comes of it; the data the model asks the app for come back
 * in the same turn. The general conversation counts with the same ones (D-138).
 */
export const TUTOR_CALLS_PER_MINUTE = 6;

/**
 * Turns of the tutor a user may ask for in a day (the last 24 hours): the free plans of the providers
 * limit the calls of the whole project in a day, so no student may spend the quota of the rest. A
 * long session of practice is far below it.
 */
export const TUTOR_CALLS_PER_DAY = 60;

/** Far above the 500 characters of the chat: room for a spoken question (6.1). */
export const MAX_MESSAGE_LENGTH = 2_000;

/**
 * The data of the queries that come back (2.5e): far above what a student has (42 exercises), well
 * below what would make the call expensive.
 */
export const MAX_RESULTS_LENGTH = 12_000;

/**
 * What the queries the model asked for gave, run by the app (2.5e): only the queries of the
 * contract, with their arguments, never a way to say anything else; and only those of the
 * conversation, which in the general one are those of the area (D-138).
 */
export function resultsSchema(tools: (name: string) => boolean = () => true) {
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
      (results) =>
        results.every((result) => tools(result.name)) &&
        toolCallsOf(
          Object.fromEntries(results.map((result) => [result.name, result.arguments])),
          'query',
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
    { type: 'done', interactionId, silent: false },
  ];
}
