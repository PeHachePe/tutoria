import { z } from 'zod';

import { TEACHER_PAGES, TEACHER_TUTOR_TOOLS } from '../../../src/app/data/tutor/teacher-tools.ts';
import { TUTOR_CHANNELS } from '../../../src/app/shared/tutor-channel.ts';
import { failure, json } from '../_shared/http.ts';
import type { LlmProvider } from '../_shared/llm-provider.ts';
import type { ProviderSetting } from '../_shared/provider-setting.ts';
import type { StaffRequests } from '../_shared/staff-requests.ts';
import type { AnswerStore } from './answer-store.ts';
import { askModel } from './ask-model.ts';
import { answerFormatOf, type ModelAnswer } from './model-answer.ts';
import { TUTOR_LANGUAGES, type TutorLanguage } from './prompt.ts';
import {
  buildTeacherMessages,
  TEACHER_PROMPT_VERSION,
  teacherCatalog,
  teacherRetryMessages,
} from './teacher-prompt.ts';
import {
  answersQueries,
  CONVERSATION_HINT_LEVEL,
  eventsOf,
  MAX_MESSAGE_LENGTH,
  queryEvents,
  resultsSchema,
  sessionSchema,
  STAFF_TUTOR_CALLS_PER_DAY,
  STAFF_TUTOR_CALLS_PER_MINUTE,
  withElusionJoke,
} from './turn.ts';

/**
 * What the teacher's mascot says when the model does not give a valid answer twice: what it can do,
 * and an invitation to ask again.
 */
export const TEACHER_DEFAULT_ANSWERS: Record<TutorLanguage, string> = {
  es: 'Uy, se me ha liado la lengua. ¿Me lo preguntas de otra forma? Puedo decirte quién necesita ayuda, cómo va un grupo o un bloque y cómo trabaja un alumno.',
  en: 'Oops, I got my tongue in a twist. Could you ask me another way? I can tell you who needs help, how a group or a block is doing and how a student works.',
  ca: 'Ui, se m’ha embolicat la llengua. M’ho preguntes d’una altra manera? Et puc dir qui necessita ajuda, com va un grup o un bloc i com treballa un alumne.',
};

/**
 * A question of the teacher's mascot (7.4o, D-174): kept only in the tab, so its latest turns always
 * come with it; the pages of the teacher; and only the data of their tools. Nothing says who asks:
 * the account does (7.4o2, D-175).
 */
export const teacherSchema = z
  .object({
    requestId: z.uuid(),
    message: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
    channel: z.enum(TUTOR_CHANNELS).optional(),
    language: z.enum(TUTOR_LANGUAGES),
    results: resultsSchema(TEACHER_TUTOR_TOOLS).optional(),
    session: sessionSchema(),
    page: z.enum(TEACHER_PAGES).optional(),
  })
  .strict();

/** What the provider is asked for: the tools of the area and, only in Bloques, assigning. */
const FORMAT_IN_BLOCKS = answerFormatOf(teacherCatalog('blocks'), {});
const FORMAT = answerFormatOf(teacherCatalog(), {});

export interface TeacherDependencies {
  /** The pending queries and the provider setting, shared with the other conversations. */
  readonly store: Pick<AnswerStore, 'keepQueries' | 'takeQueries' | 'providerSetting'>;
  /** The limit of the staff, shared with trying an exercise as a student (4.3e). */
  readonly staff: StaffRequests;
  readonly providerFor: (setting: ProviderSetting) => LlmProvider;
}

/**
 * The conversation of the teacher's mascot in the Edge Function `tutor` (7.4o2, D-174, D-175): for an
 * active teacher, which the function checks first by the account; with the limit of the staff; the
 * prompt t1, the tools of the teacher's area (assigning, only in Bloques) and the same validator, so
 * it never writes code. Nothing is kept: no interaction, no event, no turn. The only rows it touches
 * are the request it counts and, while the model waits for their data, the queries it asked for, with
 * the pseudonyms of the students as they came.
 */
export function createTeacherHandler({
  store,
  staff,
  providerFor,
}: TeacherDependencies): (userId: string, raw: unknown) => Promise<Response> {
  return async (userId, raw) => {
    const body = teacherSchema.safeParse(raw);
    if (!body.success) {
      return failure(
        400,
        'Expected { requestId, message, channel?, language, results?, session, page? }',
      );
    }
    const ask = body.data;

    if (ask.results) {
      // The data of the queries the model asked for in this request, once, with the arguments as it
      // asked for them, pseudonyms included (2.5e, D-063, D-174)
      const waited = await store.takeQueries(ask.requestId, userId);
      if (!waited || !answersQueries(ask.results, waited)) {
        return failure(400, 'The tutor asked for no such data');
      }
    } else {
      const wait = await staff.claim(
        userId,
        'tutor',
        STAFF_TUTOR_CALLS_PER_MINUTE,
        STAFF_TUTOR_CALLS_PER_DAY,
      );
      // The account was read just before: only a change in between gets here
      if (wait === null) return failure(403, 'Only an active teacher has this conversation');
      if (wait > 0) return failure(429, 'Too many questions', { 'Retry-After': String(wait) });
    }

    const setting = await store.providerSetting();
    if (!setting) return failure(503, 'No AI provider is set');
    const provider = providerFor(setting);
    const asked = await askModel(provider, {
      messages: buildTeacherMessages({
        message: ask.message,
        language: ask.language,
        session: ask.session,
        ...(ask.results ? { results: ask.results } : {}),
        ...(ask.page ? { page: ask.page } : {}),
      }),
      format: ask.page === 'blocks' ? FORMAT_IN_BLOCKS : FORMAT,
      // No exercise and no examples of syntax: no code at all (2.5d)
      rules: { catalog: teacherCatalog(ask.page) },
      mayQuery: !ask.results,
      fallback: TEACHER_DEFAULT_ANSWERS[ask.language],
      retry: teacherRetryMessages,
    });
    if ('queries' in asked) {
      await store.keepQueries(ask.requestId, userId, asked.queries);
      return queryEvents(asked.queries);
    }
    // A question always gets an answer: the default one if the model failed twice
    const answer = withElusionJoke(asked.answer as ModelAnswer, ask.session);
    return json(200, {
      events: eventsOf(answer, CONVERSATION_HINT_LEVEL, null, {
        promptVersion: TEACHER_PROMPT_VERSION,
        model: provider.model,
      }),
    });
  };
}
