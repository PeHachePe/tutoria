import { z } from 'zod';

import {
  answerHintLevel,
  elusionReaction,
  type HintLevel,
  TUTOR_TRIGGERS,
} from '../../../src/app/data/tutor/tutor-contract.ts';
import type { ToolCall } from '../../../src/app/data/tutor/tutor-tools.ts';
import { PROACTIVE_REASONS } from '../../../src/app/shared/proactive-reason.ts';
import { TUTOR_CHANNELS } from '../../../src/app/shared/tutor-channel.ts';
import type { CodeSandbox } from '../_shared/code-sandbox.ts';
import type { StaffRequests } from '../_shared/staff-requests.ts';
import type { StudentRequests } from '../_shared/student-requests.ts';
import {
  bearerToken,
  BodyTooLargeError,
  failure,
  json,
  preflight,
  readJson,
  tooLarge,
  tutorOff,
} from '../_shared/http.ts';
import { MAX_CODE_LENGTH } from '../../../src/app/data/code-runner/run-limits.ts';
import type { AnswerStore, RecordedAnswer, TutorAttempt } from './answer-store.ts';
import type { ProviderSetting } from '../_shared/provider-setting.ts';
import { checkCodeActions, tryExamples } from './code-actions.ts';
import { type LlmProvider, ProviderError } from '../_shared/llm-provider.ts';
import { ANSWER_FORMAT, type ModelAnswer, signatureOf } from './model-answer.ts';
import { askModel, type AskedQueries } from './ask-model.ts';
import { createGeneralHandler, type GeneralStore, generalSchema } from './general.ts';
import { previewAttempt, previewSchema } from './preview.ts';
import { checkReason, type ProactiveFacts } from './proactive.ts';
import { createTeacherHandler, teacherSchema } from './teacher.ts';
import {
  buildMessages,
  PROMPT_VERSION,
  type PromptInput,
  retryMessages,
  TUTOR_LANGUAGES,
  type TutorLanguage,
} from './prompt.ts';
import {
  answersQueries,
  eventsOf,
  KEPT_QUIET,
  MAX_MESSAGE_LENGTH,
  queryEvents,
  resultsSchema,
  STAFF_TUTOR_CALLS_PER_DAY,
  STAFF_TUTOR_CALLS_PER_MINUTE,
  TUTOR_CALLS_PER_DAY,
  TUTOR_CALLS_PER_MINUTE,
} from './turn.ts';

export {
  MAX_MESSAGE_LENGTH,
  MAX_RESULTS_LENGTH,
  TUTOR_CALLS_PER_DAY,
  TUTOR_CALLS_PER_MINUTE,
} from './turn.ts';

/**
 * Calls to the model a teacher may make while trying an exercise as a student (4.3e, D-061), counted
 * apart from the students' with the requests of the staff, as their mascot's (7.4o2, D-175).
 */
export const TUTOR_PREVIEWS_PER_MINUTE = STAFF_TUTOR_CALLS_PER_MINUTE;
export const TUTOR_PREVIEWS_PER_DAY = STAFF_TUTOR_CALLS_PER_DAY;

/** What the tutor says when the model does not give a valid answer twice: encouraging, no hint. */
export const DEFAULT_ANSWERS: Record<TutorLanguage, string> = {
  es: '¡Vas por buen camino! Prueba tu función con el ejemplo más sencillo y compara lo que devuelve con lo que se espera. ¿Dónde empiezan a separarse?',
  en: 'You are on the right track! Try your function with the simplest example and compare what it returns with what is expected. Where do they start to differ?',
  ca: 'Vas per bon camí! Prova la funció amb l’exemple més senzill i compara el que retorna amb el que s’espera. On comencen a separar-se?',
};

/** What every request carries, from a student or from a teacher trying an exercise. */
const askFields = {
  requestId: z.uuid(),
  kind: z.enum(TUTOR_TRIGGERS),
  // Why the tutor steps in (2.7): the server checks it (D-065)
  reason: z.enum(PROACTIVE_REASONS).optional(),
  message: z.string().trim().max(MAX_MESSAGE_LENGTH).optional(),
  // How the question arrived (7.4i1): optional, so a page loaded before it still asks
  channel: z.enum(TUTOR_CHANNELS).optional(),
  code: z.string().max(MAX_CODE_LENGTH),
  language: z.enum(TUTOR_LANGUAGES),
  // What the queries the model asked for gave, run by the app (2.5e)
  results: resultsSchema().optional(),
};

// Only a question carries a message, and it needs one, and only a question a channel (7.4i1); only
// an intervention a reason (2.6, 2.7)
const asksRight = ({
  kind,
  message,
  reason,
  channel,
}: {
  kind: string;
  message?: string;
  reason?: string;
  channel?: string;
}) =>
  (kind === 'question') === Boolean(message) &&
  (kind === 'question' || channel === undefined) &&
  (kind === 'proactive') === (reason !== undefined);

const requestSchema = z.object({ ...askFields, attemptId: z.uuid() }).refine(asksRight);

/**
 * A teacher trying an exercise as a student (4.3e, D-061): the exercise instead of an attempt. The
 * tutor never steps in on its own there: a preview has no process to read it from.
 */
const previewRequestSchema = z
  .object({ ...askFields, preview: previewSchema })
  .strict()
  .refine(asksRight)
  .refine(({ kind }) => kind !== 'proactive');

type TutorRequestBody = z.infer<typeof requestSchema>;

/** What a turn asks, whoever asks it. */
type Ask = Omit<TutorRequestBody, 'attemptId'>;

export interface TutorDependencies {
  readonly store: AnswerStore;
  /** The general conversation of the mascot (7.4k2, D-140). */
  readonly general: GeneralStore;
  /** The limits of the turns of a student, counted before the model is called (D-063). */
  readonly students: StudentRequests;
  /** The limit of the teachers who try an exercise (4.3e). */
  readonly staff: StaffRequests;
  /** The provider of the setting, with the key of the secrets. */
  readonly providerFor: (setting: ProviderSetting) => LlmProvider;
  /** Where the code is tried with the examples, so the model knows what it does now. */
  readonly sandbox: CodeSandbox;
}

/**
 * The Edge Function `tutor` (2.4): checks the session, that the attempt is the caller's and that it
 * is still open to them, counts the turn, decides the hint level, tries the code with the examples,
 * asks the model with the context of the attempt, checks its answer (2.6), keeps it with its process
 * event and answers with the events `meta` → `delta` → `done` all at once (no streaming, D-043). A
 * retry of a request already answered gets that answer back.
 *
 * With `preview` instead of `attemptId`, a teacher tries an exercise as a student (4.3e, D-061): the
 * exercise and the try come from the form, the limit is that of the staff, and the answer is the
 * same, but nothing is kept: no interaction, no process event.
 */
export function createTutorHandler({
  store,
  general,
  students,
  staff,
  providerFor,
  sandbox,
}: TutorDependencies): (request: Request) => Promise<Response> {
  const answerGeneral = createGeneralHandler({ store, general, students, providerFor });
  const answerTeacher = createTeacherHandler({ store, staff, providerFor });
  return async (request) => {
    if (request.method === 'OPTIONS') return preflight();
    if (request.method !== 'POST') return failure(405, 'Only POST');
    // The events of the request take this time, not that of the answer (D-090)
    const askedAt = new Date();
    try {
      const token = bearerToken(request);
      const userId = token ? await store.userOf(token) : null;
      if (!userId) return failure(401, 'Sign in to ask the tutor');
      const raw = await readJson(request);
      if (isPreview(raw)) return await answerPreview(userId, raw);
      // Without an attempt or an exercise, a conversation of the mascot (7.4k2, 7.4o2)
      if (isGeneral(raw)) return await converse(userId, raw);
      const body = requestSchema.safeParse(raw);
      if (!body.success) {
        return failure(
          400,
          'Expected { requestId, attemptId, kind, reason?, message?, channel?, code, language, results? }',
        );
      }
      const ask = body.data;

      const attempt = await store.findAttempt(ask.attemptId);
      // Not the owner's: the same answer as an attempt that does not exist, as the RLS gives
      if (!attempt || attempt.userId !== userId) return failure(404, 'Attempt not found');
      if (!attempt.ownerActive) return failure(403, 'The account is disabled');
      if (attempt.status === 'submitted') return failure(409, 'The attempt is submitted');
      // Hidden, not open yet or out of the group: what the student no longer sees has no tutor
      if (!attempt.open) return failure(403, 'The exercise is not open');
      // An exam in any group of the student switches off every tutor, before anything is counted,
      // replayed or answered: also the data of a query halfway and an intervention (D-150)
      if (await store.inExamMode(userId)) return tutorOff();

      const answered = await store.findAnswer(ask.requestId);
      if (answered) return replay(answered, ask.attemptId);

      if (ask.results) {
        // The data of the queries the model asked for in this request, once: the same turn goes on.
        // Anything else would hand the model text as data it never asked for (D-063). Once also
        // if the provider fails then: this trip counts no turn, so it is never one to repeat, and
        // the app asks again from the start, which does count
        const waited = await store.takeQueries(ask.requestId, userId);
        if (!waited || !answersQueries(ask.results, waited)) {
          return failure(400, 'The tutor asked for no such data');
        }
      } else {
        // Counted before the code is tried and the model called: turns at once wait theirs, and
        // one the provider fails or that only asks for data counts too
        const wait = await students.claim(
          userId,
          'tutor',
          TUTOR_CALLS_PER_MINUTE,
          TUTOR_CALLS_PER_DAY,
        );
        if (wait > 0) return failure(429, 'Too many questions', { 'Retry-After': String(wait) });
      }

      // The browser chose to step in: the data of the server must hold its reason, or the tutor
      // keeps quiet without asking the model or keeping anything. The turn is counted (D-065)
      let facts: ProactiveFacts | undefined;
      if (ask.reason) {
        const activity = await store.findActivity(ask.attemptId);
        const held =
          activity && checkReason(ask.reason, attempt.status, activity, askedAt.getTime());
        if (!held) return json(200, { events: KEPT_QUIET });
        facts = held;
      }

      const turn = await answerTurn(ask, attempt, facts);
      if (turn instanceof Response) return turn;
      if ('queries' in turn) {
        // Nothing of the answer is kept until the model gives it with the data (2.5e)
        await store.keepQueries(ask.requestId, userId, turn.queries);
        return queryEvents(turn.queries);
      }
      const { answer, hintLevel, rejected, model } = turn;

      const outcome = await store.recordAnswer({
        attemptId: ask.attemptId,
        requestId: ask.requestId,
        trigger: ask.kind,
        hintLevel,
        studentMessage: ask.kind === 'question' ? (ask.message ?? null) : null,
        answer,
        promptVersion: PROMPT_VERSION,
        model,
        rejected,
        ...(ask.reason ? { reason: ask.reason } : {}),
        ...(ask.channel ? { channel: ask.channel } : {}),
        askedAt: askedAt.toISOString(),
      });
      switch (outcome.status) {
        case 'recorded':
          return json(200, {
            events: eventsOf(answer, hintLevel, outcome.interactionId, {
              promptVersion: PROMPT_VERSION,
              model,
            }),
          });
        case 'duplicate':
          // The same request arrived twice at once: both get the answer kept first
          return await replayRecorded(store, ask);
        case 'submitted':
          return failure(409, 'The attempt is submitted');
        case 'not_found':
          return failure(404, 'Attempt not found');
      }
    } catch (error) {
      if (error instanceof BodyTooLargeError) return tooLarge();
      if (error instanceof ProviderError) {
        console.error(error.message);
        return failure(503, 'The AI provider is not available');
      }
      console.error(error);
      return failure(500, 'The tutor failed');
    }
  };

  /**
   * A conversation of the mascot without an attempt (7.4o2, D-175): the account says whose, never the
   * request. An active student has theirs (D-138) and an active teacher theirs (D-174); nobody else
   * has one. What only the conversation of the other role takes (the pages of the teacher, the data
   * of their tools, or the student's conversation kept in the account) is refused as not theirs.
   */
  async function converse(userId: string, raw: unknown): Promise<Response> {
    const account = await general.accountOf(userId);
    if (!account || account.role === 'admin') {
      return failure(403, 'Only a student or a teacher talks to the mascot');
    }
    if (!account.active) return failure(403, 'The account is disabled');
    const teacher = account.role === 'teacher';
    const [own, other] = teacher ? [teacherSchema, generalSchema] : [generalSchema, teacherSchema];
    if (!own.safeParse(raw).success && other.safeParse(raw).success) {
      return failure(
        403,
        teacher
          ? 'The conversation of a student is not a teacher’s'
          : 'The conversation of a teacher is not a student’s',
      );
    }
    return teacher ? await answerTeacher(userId, raw) : await answerGeneral(userId, raw);
  }

  /** The turn of a teacher trying an exercise: answered as a student's, and kept nowhere. */
  async function answerPreview(userId: string, raw: unknown): Promise<Response> {
    const body = previewRequestSchema.safeParse(raw);
    if (!body.success) {
      return failure(
        400,
        'Expected { requestId, preview, kind, message?, code, language, results? }, without interventions',
      );
    }
    const { preview, ...ask } = body.data;
    const wait = await staff.claim(
      userId,
      'tutor',
      TUTOR_PREVIEWS_PER_MINUTE,
      TUTOR_PREVIEWS_PER_DAY,
    );
    if (wait === null) return failure(403, 'Only a teacher tries an exercise');
    if (wait > 0) return failure(429, 'Too many questions', { 'Retry-After': String(wait) });
    const turn = await answerTurn(ask, previewAttempt(userId, ask.code, preview));
    if (turn instanceof Response) return turn;
    // Each trip of a preview counts as a request of the staff, so its data are taken as they come
    if ('queries' in turn) return queryEvents(turn.queries);
    return json(200, {
      events: eventsOf(turn.answer, turn.hintLevel, null, {
        promptVersion: PROMPT_VERSION,
        model: turn.model,
      }),
    });
  }

  /**
   * What the tutor answers to a turn about an attempt: the level, the code tried with the examples,
   * the model's answer checked (2.6) and its actions checked against the attempt (2.5f); the queries
   * the model needs answered first (2.5e); or the response to give at once, when there is no provider.
   * An intervention comes with the facts of its reason (2.7).
   */
  async function answerTurn(
    ask: Ask,
    attempt: TutorAttempt,
    proactive?: ProactiveFacts,
  ): Promise<AnsweredTurn | AskedQueries | Response> {
    const setting = await store.providerSetting();
    if (!setting) return failure(503, 'No AI provider is set');
    const provider = providerFor(setting);
    const hintLevel = answerHintLevel(ask.kind, attempt.previous, ask.message);
    const tried = await tryExamples(sandbox, attempt, ask.code);
    const asked = await askModel(
      provider,
      attemptAsk({
        kind: ask.kind,
        hintLevel,
        message: ask.message,
        code: ask.code,
        language: ask.language,
        attempt,
        tried,
        results: ask.results,
        ...(proactive ? { proactive } : {}),
      }),
    );
    if ('queries' in asked) return asked;
    // What touches the code or the submission is checked against the attempt here, and a slip
    // that keeps the code from running gets its fix. Nobody asked for an intervention, so it does
    // nothing but fix that slip, and only for repeated failures (D-065)
    const fixes = !proactive || proactive.reason === 'failures';
    const answer = asked.answer
      ? withCheckedActions(
          asked.answer,
          await checkCodeActions(
            (asked.answer.actions ?? []).filter(
              (action) => !proactive || (fixes && action.name === 'proposeFix'),
            ),
            { attempt, code: ask.code, tried, sandbox },
            { offerFix: fixes },
          ),
        )
      : null;
    return {
      answer: withElusionJoke(answer, attempt),
      hintLevel,
      rejected: asked.rejected,
      model: provider.model,
    };
  }
}

/**
 * Asked for the solution, the joke is the next one of the attempt, whatever the model chose: it
 * repeats the same one however the prompt asks it to vary (2.5).
 */
function withElusionJoke(answer: ModelAnswer | null, attempt: TutorAttempt): ModelAnswer | null {
  return answer?.elusion ? { ...answer, reaction: elusionReaction(attempt.previous) } : answer;
}

/** The answer to a turn, ready to keep and to give. */
interface AnsweredTurn {
  /** `null` means keeping quiet. */
  readonly answer: ModelAnswer | null;
  readonly hintLevel: HintLevel;
  readonly rejected: number;
  readonly model: string;
}

/** A preview carries the exercise instead of an attempt. */
function isPreview(body: unknown): boolean {
  return typeof body === 'object' && body !== null && 'preview' in body;
}

/** The general conversation carries neither an attempt nor an exercise (7.4k2). */
function isGeneral(body: unknown): boolean {
  return typeof body === 'object' && body !== null && !('attemptId' in body);
}

/** The answer with the actions that held; with none left, as an answer that does nothing. */
function withCheckedActions(answer: ModelAnswer, actions: readonly ToolCall[]): ModelAnswer {
  const { actions: _asked, ...rest } = answer;
  return actions.length > 0 ? { ...rest, actions } : rest;
}

/**
 * What the model is asked about an attempt: an intervention may keep quiet, and gets no code at all;
 * anything else may have the empty function of the exercise, the only code the tutor writes (2.5d),
 * and a question, the examples of syntax and the data of its queries (2.5e).
 */
function attemptAsk(input: PromptInput) {
  const mayKeepQuiet = input.kind === 'proactive';
  return {
    messages: buildMessages(input),
    format: ANSWER_FORMAT,
    rules: {
      mayKeepQuiet,
      skeleton: mayKeepQuiet ? undefined : signatureOf(input.attempt.exercise),
      examples: input.kind === 'question',
    },
    mayQuery: input.kind === 'question' && !input.results,
    // What `showData` draws: the data of the queries of this answer (7.4k4b)
    shown: input.results,
    fallback: mayKeepQuiet ? null : DEFAULT_ANSWERS[input.language],
    retry: retryMessages,
  };
}

/** The answer kept for the request, as it was given; a request id of another attempt is not it. */
function replay(answered: RecordedAnswer, attemptId: string): Response {
  if (answered.attemptId !== attemptId)
    return failure(400, 'The request belongs to another attempt');
  const { id, hintLevel, emotion, intensity, transcript, elusion, actions, answeredBy } = answered;
  return json(200, {
    // The reaction is not kept (D-036): the app shows the one of the emotion
    events: eventsOf(
      { message: transcript, emotion, intensity, elusion, actions: actions as ToolCall[] },
      hintLevel,
      id,
      answeredBy,
    ),
  });
}

async function replayRecorded(store: AnswerStore, ask: TutorRequestBody): Promise<Response> {
  const answered = await store.findAnswer(ask.requestId);
  if (!answered) throw new Error('A duplicate request without its answer');
  return replay(answered, ask.attemptId);
}
