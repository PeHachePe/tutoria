import type { AppLocale } from '../../../core/i18n/locale';
import { REPORT_TURNS, type ReportedTurn, type TutorReportDraft } from '../../../data/tutor-report';
import type { StudentPage } from '../../../data/tutor/tutor-tools';
import type { TutorTurn } from '../tutor-store';

/** Where the conversation is, and what the browser says of itself. */
export interface ReportContext {
  /** The attempt of the exercise; none in the general conversation. */
  readonly attemptId?: string;
  /** The page of the general conversation, if the tutor can go to it. */
  readonly page?: StudentPage;
  readonly comment: string;
  readonly language: AppLocale;
  readonly appVersion: string;
  readonly browser: string;
}

/** The browser as it names itself; nothing without a window, as when prerendering. */
export function browserOf(
  window: { readonly navigator: { readonly userAgent: string } } | null,
): string {
  return window?.navigator.userAgent ?? '';
}

/**
 * What «Informar de un problema» sends (7.4k5, D-148): the latest `REPORT_TURNS` turns as the
 * student sees them, the ones that failed too, and where they were. Nothing of a turn still
 * arriving, nor the code: the attempt says which exercise it is, and the administration needs no
 * more of the student's work to see what the tutor did.
 */
export function reportDraft(turns: readonly TutorTurn[], context: ReportContext): TutorReportDraft {
  const { attemptId, page, comment, language, appVersion, browser } = context;
  const written = comment.trim();
  return {
    conversation: attemptId ? 'exercise' : 'general',
    ...(attemptId ? { attemptId } : {}),
    ...(!attemptId && page ? { page } : {}),
    ...(written ? { comment: written } : {}),
    turns: reportedTurns(turns),
    language,
    appVersion,
    browser,
  };
}

/** The turns a report carries: whole or failed, the latest ones, oldest first. */
export function reportedTurns(turns: readonly TutorTurn[]): ReportedTurn[] {
  return turns
    .filter((turn) => turn.status !== 'answering')
    .slice(-REPORT_TURNS)
    .map((turn) => ({
      at: turn.createdAt,
      trigger: turn.trigger,
      studentMessage: turn.studentMessage,
      answer: turn.answer,
      hintLevel: turn.hintLevel,
      failed: turn.status === 'failed',
      queries: turn.queried,
      ...(turn.queryResults?.length ? { results: turn.queryResults } : {}),
      actions: turn.actions.map(({ call, status }) => ({
        name: call.name,
        arguments: call.arguments,
        status,
        // What the chat drew, which a past turn keeps without the results of its queries (7.4k4b)
        ...(call.data === undefined ? {} : { data: call.data }),
      })),
      ...(turn.answeredBy?.promptVersion ? { promptVersion: turn.answeredBy.promptVersion } : {}),
      ...(turn.answeredBy?.model ? { model: turn.answeredBy.model } : {}),
    }));
}

/** Whether there is anything to report: a turn whole or failed. */
export function hasReportableTurns(turns: readonly TutorTurn[]): boolean {
  return turns.some((turn) => turn.status !== 'answering');
}
