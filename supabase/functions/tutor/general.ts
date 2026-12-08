import { z } from 'zod';

import {
  elusionReaction,
  MAX_SESSION_TRANSCRIPT_LENGTH,
  SESSION_TURNS,
} from '../../../src/app/data/tutor/tutor-contract.ts';
import {
  isGeneralTool,
  STUDENT_PAGES,
  type ToolCall,
} from '../../../src/app/data/tutor/tutor-tools.ts';
import { TUTOR_CHANNELS } from '../../../src/app/shared/tutor-channel.ts';
import { failure, json, tutorOff } from '../_shared/http.ts';
import type { LlmProvider } from '../_shared/llm-provider.ts';
import type { ProviderSetting } from '../_shared/provider-setting.ts';
import type { StudentRequests } from '../_shared/student-requests.ts';
import type { AnswerStore, GeneralStore, RecordedGeneralAnswer } from './answer-store.ts';
import { askModel } from './ask-model.ts';
import {
  buildGeneralMessages,
  GENERAL_PROMPT_VERSION,
  generalRetryMessages,
} from './general-prompt.ts';
import { GENERAL_ANSWER_FORMAT, type ModelAnswer } from './model-answer.ts';
import { RECENT_TURNS, TUTOR_LANGUAGES, type TutorLanguage } from './prompt.ts';
import {
  answersQueries,
  eventsOf,
  MAX_MESSAGE_LENGTH,
  queryEvents,
  resultsSchema,
  TUTOR_CALLS_PER_DAY,
  TUTOR_CALLS_PER_MINUTE,
} from './turn.ts';

export type { GeneralStore } from './answer-store.ts';

/**
 * What the general conversation says when the model does not give a valid answer twice: no hint,
 * as there is no exercise, and an invitation to ask again.
 */
export const GENERAL_DEFAULT_ANSWERS: Record<TutorLanguage, string> = {
  es: 'Uy, se me ha liado la lengua. ¿Me lo preguntas de otra forma? Puedo contarte qué te queda por hacer, buscarte un ejercicio o explicarte algo de JavaScript.',
  en: 'Oops, I got my tongue in a twist. Could you ask me another way? I can tell you what you have left, find you an exercise or explain something about JavaScript.',
  ca: 'Ui, se m’ha embolicat la llengua. M’ho preguntes d’una altra manera? Et puc dir què et queda per fer, buscar-te un exercici o explicar-te alguna cosa de JavaScript.',
};

/** The general conversation has no hints: its answers go at the first level, which the app ignores. */
const GENERAL_HINT_LEVEL = 1;

/**
 * A question of the general conversation (7.4k, D-139): no attempt, no code, no kind. Its queries
 * and the turns of the session, only of the area (D-138).
 */
const generalSchema = z
  .object({
    requestId: z.uuid(),
    message: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
    channel: z.enum(TUTOR_CHANNELS).optional(),
    language: z.enum(TUTOR_LANGUAGES),
    results: resultsSchema(isGeneralTool).optional(),
    // Only when the student chose not to keep it (D-140): the latest turns of this session
    session: z
      .array(
        z
          .object({
            studentMessage: z.string().max(MAX_MESSAGE_LENGTH),
            transcript: z.string().max(MAX_SESSION_TRANSCRIPT_LENGTH),
            elusion: z.boolean(),
          })
          .strict(),
      )
      .max(SESSION_TURNS)
      .optional(),
    // Where the student is, so it does not send them there (7.4k2, D-143)
    page: z.enum(STUDENT_PAGES).optional(),
  })
  .strict();

type GeneralRequest = z.infer<typeof generalSchema>;

export interface GeneralDependencies {
  /** The pending queries and the provider setting, shared with the tutor of the exercise. */
  readonly store: Pick<
    AnswerStore,
    'keepQueries' | 'takeQueries' | 'providerSetting' | 'inExamMode'
  >;
  readonly general: GeneralStore;
  readonly students: StudentRequests;
  readonly providerFor: (setting: ProviderSetting) => LlmProvider;
}

/**
 * The general conversation of the mascot in the Edge Function `tutor` (7.4k2, D-138, D-140): only an
 * active student, with the same limits and counter as the tutor of the exercise; a prompt without
 * statement or hints (g1), the tools of the area, the latest turns and the same validator, so it
 * never writes code but the examples of the catalog. Kept in `general_interaction`, unless the
 * student chose not to keep it: then the app sends the turns of the session and nothing is kept.
 */
export function createGeneralHandler({
  store,
  general,
  students,
  providerFor,
}: GeneralDependencies): (userId: string, raw: unknown) => Promise<Response> {
  return async (userId, raw) => {
    const body = generalSchema.safeParse(raw);
    if (!body.success) {
      return failure(
        400,
        'Expected { requestId, message, channel?, language, results?, session? }',
      );
    }
    const ask = body.data;
    const account = await general.accountOf(userId);
    if (!account?.student) return failure(403, 'Only a student has the general conversation');
    if (!account.active) return failure(403, 'The account is disabled');
    // In an exam, the mascot would answer what the tutor of the exercise does not (D-137, D-150)
    if (await store.inExamMode(userId)) return tutorOff();
    const kept = ask.session === undefined;

    if (kept) {
      const answered = await general.findGeneralAnswer(ask.requestId);
      if (answered) return replay(answered, userId);
    }

    if (ask.results) {
      // The data of the queries the model asked for in this request, once (2.5e, D-063)
      const waited = await store.takeQueries(ask.requestId, userId);
      if (!waited || !answersQueries(ask.results, waited)) {
        return failure(400, 'The tutor asked for no such data');
      }
    } else {
      // The same counter as the tutor of the exercise: the quota of the provider is one (D-138)
      const wait = await students.claim(
        userId,
        'tutor',
        TUTOR_CALLS_PER_MINUTE,
        TUTOR_CALLS_PER_DAY,
      );
      if (wait > 0) return failure(429, 'Too many questions', { 'Retry-After': String(wait) });
    }

    const setting = await store.providerSetting();
    if (!setting) return failure(503, 'No AI provider is set');
    const provider = providerFor(setting);
    const previous = kept ? await general.recentTurns(userId, RECENT_TURNS) : [];
    const asked = await askModel(provider, {
      messages: buildGeneralMessages({
        message: ask.message,
        language: ask.language,
        previous,
        ...(ask.session ? { session: ask.session } : {}),
        ...(ask.results ? { results: ask.results } : {}),
        ...(ask.page ? { page: ask.page } : {}),
      }),
      format: GENERAL_ANSWER_FORMAT,
      // No exercise: no skeleton, so no code at all but the examples of the catalog (2.5d)
      rules: { examples: true, examplesInRefusals: false, tools: isGeneralTool },
      mayQuery: !ask.results,
      // What `showData` draws: the data of the queries of this answer (7.4k4b)
      shown: ask.results,
      fallback: GENERAL_DEFAULT_ANSWERS[ask.language],
      retry: generalRetryMessages,
    });
    if ('queries' in asked) {
      await store.keepQueries(ask.requestId, userId, asked.queries);
      return queryEvents(asked.queries);
    }
    // A question always gets an answer: the default one if the model failed twice
    const answer = withElusionJoke(asked.answer as ModelAnswer, kept ? previous : ask.session);

    const answeredBy = { promptVersion: GENERAL_PROMPT_VERSION, model: provider.model };
    if (!kept) {
      return json(200, { events: eventsOf(answer, GENERAL_HINT_LEVEL, null, answeredBy) });
    }
    const outcome = await general.recordGeneralAnswer({
      userId,
      requestId: ask.requestId,
      studentMessage: ask.message,
      ...(ask.channel ? { channel: ask.channel } : {}),
      answer,
      promptVersion: GENERAL_PROMPT_VERSION,
      model: provider.model,
      rejected: asked.rejected,
    });
    if (outcome.status === 'recorded') {
      return json(200, {
        events: eventsOf(answer, GENERAL_HINT_LEVEL, outcome.interactionId, answeredBy),
      });
    }
    // The same request arrived twice at once: both get the answer kept first
    return await replayRecorded(general, ask, userId);
  };
}

/** Asked for the solution, the next joke of the conversation, whatever the model chose (2.5). */
function withElusionJoke(
  answer: ModelAnswer,
  previous: readonly { readonly elusion: boolean }[] = [],
): ModelAnswer {
  return answer.elusion ? { ...answer, reaction: elusionReaction(previous) } : answer;
}

/** The answer kept for the request, as it was given; a request id of another student is not it. */
function replay(answered: RecordedGeneralAnswer, userId: string): Response {
  if (answered.userId !== userId) return failure(400, 'The request belongs to another student');
  const { id, emotion, intensity, transcript, elusion, actions, answeredBy } = answered;
  return json(200, {
    // The reaction is not kept (D-036): the app shows the one of the emotion
    events: eventsOf(
      { message: transcript, emotion, intensity, elusion, actions: actions as ToolCall[] },
      GENERAL_HINT_LEVEL,
      id,
      answeredBy,
    ),
  });
}

async function replayRecorded(
  general: GeneralStore,
  ask: GeneralRequest,
  userId: string,
): Promise<Response> {
  const answered = await general.findGeneralAnswer(ask.requestId);
  if (!answered) throw new Error('A duplicate request without its answer');
  return replay(answered, userId);
}
