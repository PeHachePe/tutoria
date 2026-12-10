import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database, Json } from '../../../src/app/data/supabase/database.types.ts';
import type { Intensity, ToolRequest } from '../../../src/app/data/tutor/tutor-contract.ts';
import { isOpenAccount } from '../_shared/open-account.ts';
import type {
  GeneralAccount,
  GeneralRecordOutcome,
  GeneralStore,
  GeneralTurn,
  NewGeneralAnswer,
  RecordedGeneralAnswer,
} from './answer-store.ts';

/** A request id already kept: the unique key of `general_interaction`. */
const UNIQUE_VIOLATION = '23505';

/** The general conversation of the mascot (7.4k2), with `service_role`, which skips the RLS. */
export class SupabaseGeneralStore implements GeneralStore {
  constructor(private readonly admin: SupabaseClient<Database>) {}

  async accountOf(userId: string): Promise<GeneralAccount | null> {
    const { data, error } = await this.admin
      .from('app_user')
      .select('role, status, must_change_password')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw new Error(`Reading the account failed: ${error.message}`);
    return data && { student: data.role === 'student', active: isOpenAccount(data) };
  }

  async recentTurns(userId: string, limit: number): Promise<readonly GeneralTurn[]> {
    const { data, error } = await this.admin
      .from('general_interaction')
      .select('student_message, transcript, emotion, intensity, elusion, actions')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(`Reading the conversation failed: ${error.message}`);
    return [...data].reverse().map((turn) => ({
      studentMessage: turn.student_message,
      transcript: turn.transcript,
      emotion: turn.emotion,
      intensity: turn.intensity as Intensity,
      elusion: turn.elusion,
      // A check of the table makes it a list; the server wrote only calls of the contract
      actions: turn.actions as unknown as ToolRequest[],
    }));
  }

  async findGeneralAnswer(requestId: string): Promise<RecordedGeneralAnswer | null> {
    const { data, error } = await this.admin
      .from('general_interaction')
      .select(
        'id, user_id, emotion, intensity, transcript, elusion, actions, prompt_version, model',
      )
      .eq('request_id', requestId)
      .maybeSingle();
    if (error) throw new Error(`Reading the answer failed: ${error.message}`);
    return (
      data && {
        id: data.id,
        userId: data.user_id,
        emotion: data.emotion,
        intensity: data.intensity as Intensity,
        transcript: data.transcript,
        elusion: data.elusion,
        actions: data.actions as unknown as ToolRequest[],
        answeredBy: { promptVersion: data.prompt_version, model: data.model },
      }
    );
  }

  async recordGeneralAnswer({
    userId,
    requestId,
    studentMessage,
    channel,
    answer,
    promptVersion,
    model,
    rejected,
  }: NewGeneralAnswer): Promise<GeneralRecordOutcome> {
    const { data, error } = await this.admin
      .from('general_interaction')
      .insert({
        user_id: userId,
        request_id: requestId,
        student_message: studentMessage,
        channel: channel ?? null,
        transcript: answer.message,
        emotion: answer.emotion,
        intensity: answer.intensity,
        elusion: answer.elusion,
        actions: (answer.actions ?? []) as unknown as NonNullable<Json>,
        prompt_version: promptVersion,
        model,
        rejected_answers: rejected,
      })
      .select('id')
      .single();
    if (error?.code === UNIQUE_VIOLATION) return { status: 'duplicate' };
    if (error) throw new Error(`Keeping the answer failed: ${error.message}`);
    return { status: 'recorded', interactionId: data.id };
  }
}
