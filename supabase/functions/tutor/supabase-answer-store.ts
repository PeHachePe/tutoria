import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database, Json, Tables } from '../../../src/app/data/supabase/database.types.ts';
import type { ExerciseTranslations } from '../../../src/app/data/localized-text.ts';
import type {
  HintLevel,
  Intensity,
  ToolRequest,
} from '../../../src/app/data/tutor/tutor-contract.ts';
import type { AttemptEvent } from '../../../src/app/shared/proactive-reason.ts';
import type { TutorChannel } from '../../../src/app/shared/tutor-channel.ts';
import { isOpenAccount } from '../_shared/open-account.ts';
import type { ProviderSetting } from '../_shared/provider-setting.ts';
import { readProviderSetting } from '../_shared/supabase-provider-setting.ts';
import type {
  AnswerStore,
  AttemptActivity,
  LastRun,
  NewAnswer,
  RecordedAnswer,
  RecordOutcome,
  TutorAttempt,
} from './answer-store.ts';

/** The columns the selects ask for of the nested rows, which come out untyped under Deno. */
type SelectedTest = Pick<
  Tables<'test'>,
  'id' | 'input' | 'expected_output' | 'is_hidden' | 'position'
>;
type SelectedTurn = Pick<
  Tables<'tutor_interaction'>,
  | 'trigger'
  | 'hint_level'
  | 'student_message'
  | 'transcript'
  | 'emotion'
  | 'intensity'
  | 'elusion'
  | 'actions'
  | 'created_at'
>;

/**
 * The events the server records, which the browser cannot write: what the reasons of the tutor are
 * read from. Enough for any attempt; the limit of the API is 1000 rows (`max_rows`).
 */
const SERVER_EVENTS = ['run', 'proactive_intervention', 'hint_requested', 'submit'] as const;
const MAX_SERVER_EVENTS = 1000;

/** The events of the browser that are activity: only the latest one counts (2.7). */
const BROWSER_ACTIVITY = ['paste', 'focus_gained'] as const;

/** The tables and the functions of step 2.4, with `service_role`, which skips the RLS. */
export class SupabaseAnswerStore implements AnswerStore {
  constructor(private readonly admin: SupabaseClient<Database>) {}

  async userOf(token: string): Promise<string | null> {
    const { data, error } = await this.admin.auth.getUser(token);
    return error ? null : data.user.id;
  }

  async findAttempt(attemptId: string): Promise<TutorAttempt | null> {
    const [attempt, lastRun, open] = await Promise.all([
      this.admin
        .from('attempt')
        .select(
          'user_id, status, current_code, app_user(status, must_change_password), exercise(title, statement, topics, source_locale, translations, function_name, parameters, test(id, input, expected_output, is_hidden, position)), tutor_interaction(trigger, hint_level, student_message, transcript, emotion, intensity, elusion, actions, created_at)',
        )
        .eq('id', attemptId)
        .maybeSingle(),
      this.admin
        .from('process_event')
        .select('detail')
        .eq('attempt_id', attemptId)
        .eq('type', 'run')
        .order('received_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      this.admin.rpc('is_open_attempt', { target_attempt_id: attemptId }),
    ]);
    if (attempt.error) throw new Error(`Reading the attempt failed: ${attempt.error.message}`);
    if (open.error) throw new Error(`Reading the attempt failed: ${open.error.message}`);
    if (lastRun.error) throw new Error(`Reading the last run failed: ${lastRun.error.message}`);
    const data = attempt.data;
    if (!data?.exercise || !data.app_user) return null;
    return {
      userId: data.user_id,
      ownerActive: isOpenAccount(data.app_user),
      status: data.status,
      open: open.data,
      currentCode: data.current_code,
      exercise: {
        title: data.exercise.title,
        statement: data.exercise.statement,
        topics: data.exercise.topics,
        sourceLocale: data.exercise.source_locale,
        // A check of the table gives it this shape (is_valid_exercise_translations)
        translations: data.exercise.translations as ExerciseTranslations,
        functionName: data.exercise.function_name,
        parameters: data.exercise.parameters,
        tests: data.exercise.test
          .toSorted((a: SelectedTest, b: SelectedTest) => a.position - b.position)
          .map((test: SelectedTest) => ({
            id: test.id,
            input: test.input as unknown[],
            expectedOutput: test.expected_output,
            isHidden: test.is_hidden,
          })),
      },
      lastRun: (lastRun.data?.detail ?? null) as LastRun | null,
      previous: data.tutor_interaction
        .toSorted((a: SelectedTurn, b: SelectedTurn) => a.created_at.localeCompare(b.created_at))
        .map((turn: SelectedTurn) => ({
          trigger: turn.trigger,
          hintLevel: turn.hint_level as HintLevel,
          studentMessage: turn.student_message,
          transcript: turn.transcript,
          emotion: turn.emotion,
          intensity: turn.intensity as Intensity,
          elusion: turn.elusion,
          // A check of the table makes it a list; the server wrote only calls of the contract
          actions: turn.actions as unknown as ToolRequest[],
        })),
    };
  }

  async inExamMode(userId: string): Promise<boolean> {
    const { data, error } = await this.admin
      .rpc('exam_groups_of', { target_user_id: userId })
      .select('id')
      .limit(1);
    if (error) throw new Error(`Reading the exam mode failed: ${error.message}`);
    return data.length > 0;
  }

  async findActivity(attemptId: string): Promise<AttemptActivity | null> {
    const [attempt, events, browser] = await Promise.all([
      this.admin
        .from('attempt')
        .select(
          'updated_at, exercise(max_repeated_failures, max_idle_minutes), tutor_interaction(created_at, trigger)',
        )
        .eq('id', attemptId)
        .maybeSingle(),
      this.admin
        .from('process_event')
        .select('type, timestamp, detail')
        .eq('attempt_id', attemptId)
        .in('type', SERVER_EVENTS)
        .order('timestamp', { ascending: false })
        .limit(MAX_SERVER_EVENTS),
      this.admin
        .from('process_event')
        .select('type, timestamp')
        .eq('attempt_id', attemptId)
        .in('type', BROWSER_ACTIVITY)
        .order('timestamp', { ascending: false })
        .limit(1),
    ]);
    if (attempt.error) throw new Error(`Reading the activity failed: ${attempt.error.message}`);
    if (events.error) throw new Error(`Reading the events failed: ${events.error.message}`);
    if (browser.error) throw new Error(`Reading the events failed: ${browser.error.message}`);
    const data = attempt.data;
    if (!data?.exercise) return null;
    const asked = data.tutor_interaction
      .filter((turn: Pick<SelectedTurn, 'trigger'>) => turn.trigger !== 'proactive')
      .map((turn: Pick<SelectedTurn, 'created_at'>) => turn.created_at)
      .toSorted();
    return {
      updatedAt: data.updated_at,
      thresholds: {
        maxRepeatedFailures: data.exercise.max_repeated_failures,
        maxIdleMinutes: data.exercise.max_idle_minutes,
      },
      // In any order: the reasons sort them. The server wrote their detail (2.8), read as it is
      events: [...events.data, ...browser.data] as unknown as AttemptEvent[],
      lastTurnAt: asked.at(-1) ?? null,
    };
  }

  async findAnswer(requestId: string): Promise<RecordedAnswer | null> {
    const { data, error } = await this.admin
      .from('tutor_interaction')
      .select(
        'id, attempt_id, hint_level, emotion, intensity, transcript, elusion, actions, prompt_version, model',
      )
      .eq('request_id', requestId)
      .maybeSingle();
    if (error) throw new Error(`Reading the answer failed: ${error.message}`);
    return (
      data && {
        id: data.id,
        attemptId: data.attempt_id,
        hintLevel: data.hint_level as HintLevel,
        emotion: data.emotion,
        intensity: data.intensity as Intensity,
        transcript: data.transcript,
        elusion: data.elusion,
        actions: data.actions as unknown as ToolRequest[],
        // Answers kept before 2.5 have no model
        answeredBy: {
          promptVersion: data.prompt_version,
          ...(data.model ? { model: data.model } : {}),
        },
      }
    );
  }

  async keepQueries(
    requestId: string,
    userId: string,
    queries: readonly ToolRequest[],
  ): Promise<void> {
    const { error } = await this.admin.rpc('keep_tutor_queries', {
      target_request_id: requestId,
      target_user_id: userId,
      asked_calls: queries as unknown as Json,
    });
    if (error) throw new Error(`Keeping the queries failed: ${error.message}`);
  }

  async takeQueries(requestId: string, userId: string): Promise<readonly ToolRequest[] | null> {
    const { data, error } = await this.admin.rpc('take_tutor_queries', {
      target_request_id: requestId,
      target_user_id: userId,
    });
    if (error) throw new Error(`Reading the queries failed: ${error.message}`);
    // `keep_tutor_queries` wrote only calls of the contract
    return (data ?? null) as unknown as ToolRequest[] | null;
  }

  providerSetting(): Promise<ProviderSetting | null> {
    return readProviderSetting(this.admin);
  }

  async recordAnswer(answer: NewAnswer): Promise<RecordOutcome> {
    const { data, error } = await this.admin.rpc('record_tutor_interaction', {
      target_attempt_id: answer.attemptId,
      target_request_id: answer.requestId,
      asked_trigger: answer.trigger,
      answer_hint_level: answer.hintLevel,
      // The generated types do not know SQL arguments may be null: a hint or an intervention has none
      asked_message: answer.studentMessage as string,
      answer_transcript: answer.answer?.message ?? '',
      answer_emotion: answer.answer?.emotion ?? 'encouragement',
      answer_intensity: answer.answer?.intensity ?? 1,
      answer_elusion: answer.answer?.elusion ?? false,
      answer_prompt_version: answer.promptVersion,
      answer_model: answer.model,
      answer_silent: answer.answer === null,
      answer_rejected: answer.rejected,
      answer_actions: (answer.answer?.actions ?? []) as unknown as Json,
      // The generated types do not know SQL arguments may be null: only an intervention has one
      answer_reason: answer.reason as string,
      asked_at: answer.askedAt,
      // The generated types do not know SQL arguments may be null: only a question has one
      asked_channel: answer.channel as TutorChannel,
    });
    // Raised by record_tutor_interaction (20261205120000_tutor_channel.sql) and its unique
    // request id
    if (error?.code === '23505') return { status: 'duplicate' };
    if (error?.code === 'P0001') return { status: 'submitted' };
    if (error?.code === 'P0002') return { status: 'not_found' };
    if (error) throw new Error(`Recording the answer failed: ${error.message}`);
    return { status: 'recorded', interactionId: data ?? null };
  }
}
