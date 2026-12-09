import { inject, Service } from '@angular/core';

import type { Attempt, AttemptHistory } from '../attempt';
import { AttemptService } from '../attempt-service';
import type { RunDetail } from '../process-event';
import { SUPABASE_CLIENT } from './supabase-client';
import { unwrap } from './supabase-error';
import { toAttempt, toProcessEvent, toTutorInteraction } from './supabase-rows';

/**
 * The student's attempts in Supabase. The status only changes on the server (2.4): the trigger
 * that sends it back to `in_progress` when the code changes, and the functions `open_attempt` and
 * `submit_attempt` (2.1), and `retry_attempt` (2.5c). The client may only write `current_code`.
 */
@Service({ autoProvided: false })
export class SupabaseAttemptService extends AttemptService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  /** Two tabs opening it at once get the same attempt (unique per student, assignment and number). */
  async openOrCreate(assignmentId: string, number?: number): Promise<Attempt> {
    const row = unwrap(
      await this.supabase
        .rpc('open_attempt', { target_assignment_id: assignmentId, attempt_number: number })
        .single(),
    );
    return toAttempt(row);
  }

  /**
   * Those of the signed-in user: the RLS would also give a teacher those of their groups. The
   * session is read from the client, without a request.
   */
  async list(assignmentId: string): Promise<Attempt[]> {
    const { data } = await this.supabase.auth.getSession();
    const rows = unwrap(
      await this.supabase
        .from('attempt')
        .select()
        .eq('assignment_id', assignmentId)
        .eq('user_id', data.session?.user.id ?? '')
        .order('number'),
    );
    return rows.map(toAttempt);
  }

  /** Two tabs practising again at once get the same new attempt. */
  async retry(assignmentId: string): Promise<Attempt> {
    const row = unwrap(
      await this.supabase.rpc('retry_attempt', { target_assignment_id: assignmentId }).single(),
    );
    return toAttempt(row);
  }

  /** A submitted attempt rejects the change (`invalid`), and another's is not found (RLS). */
  async saveCode(attemptId: string, code: string): Promise<Attempt> {
    const row = unwrap(
      await this.supabase
        .from('attempt')
        .update({ current_code: code })
        .eq('id', attemptId)
        .select()
        .single(),
    );
    return toAttempt(row);
  }

  async submit(attemptId: string): Promise<Attempt> {
    const row = unwrap(
      await this.supabase.rpc('submit_attempt', { target_attempt_id: attemptId }).single(),
    );
    return toAttempt(row);
  }

  async lastRun(attemptId: string): Promise<RunDetail | null> {
    const row = unwrap(
      await this.supabase
        .from('process_event')
        .select()
        .eq('attempt_id', attemptId)
        .eq('type', 'run')
        .order('timestamp', { ascending: false })
        .limit(1)
        .maybeSingle(),
    );
    // Only runs: their detail has the shape the server writes for them (2.8)
    return row ? (toProcessEvent(row).detail as RunDetail) : null;
  }

  async history(attemptId: string): Promise<AttemptHistory> {
    const [attempt, events, interactions] = await Promise.all([
      this.supabase.from('attempt').select().eq('id', attemptId).single(),
      this.supabase.from('process_event').select().eq('attempt_id', attemptId).order('timestamp'),
      this.supabase
        .from('tutor_interaction')
        .select()
        .eq('attempt_id', attemptId)
        .order('created_at'),
    ]);
    return {
      attempt: toAttempt(unwrap(attempt)),
      events: unwrap(events).map(toProcessEvent),
      interactions: unwrap(interactions).map(toTutorInteraction),
    };
  }

  /**
   * Only `helpful`, and only in their own attempts: that is all the column privilege and the policy
   * of `tutor_interaction` allow (7.4i4, D-152). An answer of somebody else matches no row.
   */
  async rateAnswer(interactionId: string, helpful: boolean | null): Promise<void> {
    unwrap(
      await this.supabase
        .from('tutor_interaction')
        .update({ helpful })
        .eq('id', interactionId)
        .select('id')
        .single(),
    );
  }
}
