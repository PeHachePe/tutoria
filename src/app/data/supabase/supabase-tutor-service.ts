import { MediaMatcher } from '@angular/cdk/layout';
import { inject, Service } from '@angular/core';

import { DataError } from '../data-error';
import type { AssignedGroup } from '../exercise';
import {
  GENERAL_CONVERSATION_SHOWN,
  type GeneralInteraction,
  type GeneralTutorRequest,
  type TeacherTutorRequest,
  type Intensity,
  type ToolRequest,
  type TutorEvent,
  type TutorPreviewRequest,
  type TutorRequest,
} from '../tutor';
import type { Json, Tables } from './database.types';
import type { TutorReportDraft } from '../tutor-report';
import { TutorService } from '../tutor-service';
import { TUTOR_TYPING_MS, typeOut } from '../tutor/typing';
import { SUPABASE_CLIENT } from './supabase-client';
import { check, toFunctionDataError, unwrap } from './supabase-error';
import { toSubject } from './supabase-rows';

/** The Edge Function of the tutor (`supabase/functions/tutor`). */
export const TUTOR_FUNCTION = 'tutor';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** What the Edge Function answers: the whole answer, already checked (D-043). */
interface TutorAnswer {
  readonly events: readonly TutorEvent[];
}

/**
 * The tutor in the Edge Function `tutor` (2.4): it decides the level, asks the model, checks its
 * answer and keeps it, and answers with every event at once (no streaming, D-043). Here the text
 * appears a few words at a time, like the scripted tutor, so reading it feels like a chat; at once
 * with reduced motion.
 */
@Service({ autoProvided: false })
export class SupabaseTutorService extends TutorService {
  private readonly supabase = inject(SUPABASE_CLIENT);
  private readonly typingMs = inject(TUTOR_TYPING_MS);
  private readonly media = inject(MediaMatcher);

  ask(request: TutorRequest): AsyncIterable<TutorEvent> {
    return this.answer(request);
  }

  /** `my_exam_groups` gives those of the session, with the class and subject the RLS lets it read. */
  async examGroups(): Promise<readonly AssignedGroup[]> {
    const rows = unwrap(
      await this.supabase
        .rpc('my_exam_groups')
        .select('id, label, school_class(name, school_year), subject(*)'),
    );
    return rows.map((row) => ({
      id: row.id,
      name: row.school_class.name,
      label: row.label,
      subject: toSubject(row.subject),
      schoolYear: row.school_class.school_year,
    }));
  }

  /** Realtime of `class_group`: the RLS lets the student see only the changes of their groups. */
  watchExamGroups(onChange: () => void): () => void {
    const channel = this.supabase
      .channel('exam-mode')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'class_group' }, () =>
        onChange(),
      )
      .subscribe();
    return () => void this.supabase.removeChannel(channel);
  }

  /** The same function, with the exercise instead of the attempt (4.3e, D-061). */
  tryOut(request: TutorPreviewRequest): AsyncIterable<TutorEvent> {
    return this.answer(request);
  }

  /**
   * The latest turns of the general conversation (7.4k2): the RLS gives only those of the student
   * signed in, and nothing to the staff.
   */
  async conversation(): Promise<readonly GeneralInteraction[]> {
    const rows = unwrap(
      await this.supabase
        .from('general_interaction')
        .select(
          'id, student_message, channel, transcript, emotion, intensity, elusion, actions, prompt_version, model, created_at',
        )
        .order('created_at', { ascending: false })
        .limit(GENERAL_CONVERSATION_SHOWN),
    );
    return [...rows].reverse().map(toGeneralInteraction);
  }

  /** The same function: a request without an attempt is the general conversation (7.4k2). */
  converse(request: GeneralTutorRequest): AsyncIterable<TutorEvent> {
    return this.answer(request);
  }

  /**
   * The same function and the same request without an attempt (7.4o, D-174): the server tells the
   * teacher's conversation from the student's by the account, never by anything sent here.
   */
  converseAsTeacher(request: TeacherTutorRequest): AsyncIterable<TutorEvent> {
    return this.answer(request);
  }

  /** The turns of the student the server counted in the last 24 hours (`my_tutor_requests`). */
  async requestTimes(): Promise<readonly string[]> {
    return unwrap(await this.supabase.rpc('my_tutor_requests'));
  }

  async report({
    conversation,
    attemptId,
    page,
    comment,
    turns,
    language,
    appVersion,
    browser,
  }: TutorReportDraft): Promise<void> {
    unwrap(
      await this.supabase.rpc('report_tutor_problem', {
        report_conversation: conversation,
        // What the app showed: turns of the contract, read back by the administration as they were
        report_turns: turns as unknown as Json,
        report_language: language,
        report_app_version: appVersion,
        report_browser: browser,
        ...(attemptId ? { report_attempt_id: attemptId } : {}),
        ...(page ? { report_page: page } : {}),
        ...(comment ? { report_comment: comment } : {}),
      }),
    );
  }

  /**
   * «Borrar la conversación» (D-140): every turn of the student signed in. The RLS lets them delete
   * only theirs; the filter says whose, as PostgREST deletes nothing without one.
   */
  async clearConversation(): Promise<void> {
    const { data } = await this.supabase.auth.getSession();
    check(
      await this.supabase
        .from('general_interaction')
        .delete()
        .eq('user_id', data.session?.user.id ?? ''),
    );
  }

  private async *answer(
    request: TutorRequest | TutorPreviewRequest | GeneralTutorRequest | TeacherTutorRequest,
  ): AsyncGenerator<TutorEvent> {
    const { data, error } = await this.supabase.functions.invoke<TutorAnswer>(TUTOR_FUNCTION, {
      body: request,
    });
    if (error) throw toFunctionDataError(error);
    if (!data?.events) throw new DataError('unknown', 'The tutor came back empty');
    const typing = !this.media.matchMedia(REDUCED_MOTION_QUERY).matches;
    for (const event of data.events) {
      if (event.type === 'delta' && typing) {
        for await (const text of typeOut(event.text, this.typingMs)) {
          yield { type: 'delta', text };
        }
      } else {
        yield event;
      }
    }
  }
}

/** A row of `general_interaction` as the app reads it. */
function toGeneralInteraction(
  row: Pick<
    Tables<'general_interaction'>,
    | 'id'
    | 'student_message'
    | 'channel'
    | 'transcript'
    | 'emotion'
    | 'intensity'
    | 'elusion'
    | 'actions'
    | 'prompt_version'
    | 'model'
    | 'created_at'
  >,
): GeneralInteraction {
  // A check of the table makes `actions` a list; the server writes only calls of the contract
  const actions = row.actions as unknown as readonly ToolRequest[];
  return {
    id: row.id,
    studentMessage: row.student_message,
    ...(row.channel ? { channel: row.channel } : {}),
    transcript: row.transcript,
    emotion: row.emotion,
    intensity: row.intensity as Intensity,
    elusion: row.elusion,
    ...(actions.length > 0 ? { actions } : {}),
    promptVersion: row.prompt_version,
    model: row.model,
    createdAt: row.created_at,
  };
}
