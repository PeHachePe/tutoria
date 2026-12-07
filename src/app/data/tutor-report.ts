import type { AppLocale } from '../core/i18n/locale';
import type { TranslatableExercise } from './localized-text';
import type { HintLevel, ToolResult, TutorTrigger } from './tutor/tutor-contract';
import type { StudentPage } from './tutor/tutor-tools';

/**
 * The room a report takes, as `tutor_report.turns` checks it (bytes of its JSON): ten turns with the
 * longest data of the queries the server takes (`MAX_RESULTS_LENGTH`), written with accents.
 */
export const MAX_REPORT_TURNS_BYTES = 500_000;

/**
 * The latest turns a report carries (7.4k5, D-148): enough to see what led to the problem, and no
 * more of a conversation that may be long. The table checks it too (`tutor_report.turns`).
 */
export const REPORT_TURNS = 10;

/**
 * The reports a student may send in a day, as `report_tutor_problem()` counts them: past them,
 * `rate_limited`. Enough for a bad day, and the list of the administration stays readable.
 */
export const TUTOR_REPORTS_PER_DAY = 20;

/** «¿Qué ha pasado?», as the table keeps it. */
export const MAX_REPORT_COMMENT_LENGTH = 2_000;

/** Which conversation a report is about: an attempt, or the general one outside any exercise. */
export type ReportedConversation = 'exercise' | 'general';

/** A turn as the student saw it, with what answered and what the tutor did (7.4k5). */
export interface ReportedTurn {
  readonly at: string;
  readonly trigger: TutorTrigger;
  /** What the student wrote or said; null for a hint or an intervention. */
  readonly studentMessage: string | null;
  /** The answer as it was shown: empty if it failed. */
  readonly answer: string;
  /** None in the general conversation, which has no hints. */
  readonly hintLevel: HintLevel | null;
  /** Whether it arrived whole or failed, as the panel said. */
  readonly failed: boolean;
  /** The queries of the student's data it made before answering, by name. */
  readonly queries: readonly string[];
  /**
   * What those queries gave, with their arguments, as the tutor got them: within
   * `MAX_RESULTS_LENGTH`, as the server takes them. None if the turn made none.
   */
  readonly results?: readonly ToolResult[];
  /** Its actions with their arguments and how each one ended (`pending`, `done`…). */
  readonly actions: readonly ReportedAction[];
  /** What answered; none for a turn that failed, or one kept before 7.4k5. */
  readonly promptVersion?: string;
  readonly model?: string;
}

export interface ReportedAction {
  readonly name: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  readonly status: string;
  /** What a `showData` drew, as the student saw it (7.4k4b): also in a past turn. */
  readonly data?: unknown;
}

/** What «Informar de un problema» sends: all of it is listed in the dialog before sending. */
export interface TutorReportDraft {
  readonly conversation: ReportedConversation;
  /** The attempt of the exercise; only in the conversation of an exercise. */
  readonly attemptId?: string;
  /** The page of the general conversation, if the tutor can go to it. */
  readonly page?: StudentPage;
  /** «¿Qué ha pasado?»: optional. */
  readonly comment?: string;
  /** Oldest first, up to `REPORT_TURNS`. */
  readonly turns: readonly ReportedTurn[];
  readonly language: AppLocale;
  readonly appVersion: string;
  readonly browser: string;
}

/** A report as the administration reads it, in Informes. */
export interface TutorReport extends TutorReportDraft {
  readonly id: string;
  readonly student: { readonly id: string; readonly name: string };
  /** The exercise of the attempt; none in the general conversation. */
  readonly exercise?: TranslatableExercise & { readonly id: string };
  readonly createdAt: string;
  /** When the administration marked it as reviewed; null until then. */
  readonly reviewedAt: string | null;
}
